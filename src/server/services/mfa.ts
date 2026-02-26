import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { emailTokens, recoveryCodes, users } from "@/db/schema";
import { generateId } from "@/lib/id";
import { decrypt, encrypt, hashSecret, randomCode, randomRecoveryCode } from "@/server/security/crypto";
import { generateTotpSecret, totpUri, verifyTotp } from "@/server/security/totp";
import { sendMail, otpMail } from "@/server/services/mail";
import { confirmPassword, issueToken, logEvent, notify, requireVerifiedEmail } from "@/server/services/account";
import { ConflictError, ForbiddenError, UnauthorizedError } from "@/server/errors/app-error";

const MAX_ATTEMPTS = 5;
const codeHash = (userId: string, code: string) => hashSecret(`${userId}:${code}`);

export type MfaMethod = "totp" | "email" | "recovery";

export async function startTotpSetup(user: { id: string; email: string; totpEnabled?: boolean }) {
  const [row] = await db.select({ enabled: users.totpEnabled }).from(users).where(eq(users.id, user.id));
  if (row?.enabled) throw new ConflictError("Authenticator app is already turned on.");
  const secret = generateTotpSecret();
  await db.update(users).set({ totpSecretEnc: encrypt(secret), updatedAt: new Date() }).where(eq(users.id, user.id));
  return { secret, uri: totpUri(secret, user.email) };
}

async function newRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: 8 }, randomRecoveryCode);
  await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  await db.insert(recoveryCodes).values(
    codes.map((c) => ({ id: generateId("rc"), userId, codeHash: codeHash(userId, c) }))
  );
  return codes;
}

export async function enableTotp(userId: string, code: string): Promise<string[]> {
  const [row] = await db.select({ enc: users.totpSecretEnc, enabled: users.totpEnabled }).from(users).where(eq(users.id, userId));
  if (!row?.enc) throw new ConflictError("Start the authenticator setup first.");
  if (row.enabled) throw new ConflictError("Authenticator app is already turned on.");
  const step = verifyTotp(decrypt(row.enc), code);
  if (step === null) throw new UnauthorizedError("That code is not valid. Check the time on your device and try again.");
  await db.update(users).set({ totpEnabled: true, totpLastStep: step, updatedAt: new Date() }).where(eq(users.id, userId));
  const codes = await newRecoveryCodes(userId);
  await logEvent(userId, "2FA_ENABLED", "Authenticator app");
  await notify(userId, "security", "Two-factor authentication is on", "Keep your recovery codes somewhere safe.", "/security");
  return codes;
}

export async function disableTotp(userId: string, password: string) {
  await confirmPassword(userId, password);
  await db
    .update(users)
    .set({ totpEnabled: false, totpSecretEnc: null, totpLastStep: null, updatedAt: new Date() })
    .where(eq(users.id, userId));
  await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  await logEvent(userId, "2FA_DISABLED", "Authenticator app");
}

export async function regenerateRecoveryCodes(userId: string, password: string): Promise<string[]> {
  await confirmPassword(userId, password);
  const [row] = await db.select({ enabled: users.totpEnabled }).from(users).where(eq(users.id, userId));
  if (!row?.enabled) throw new ConflictError("Turn on the authenticator app first.");
  const codes = await newRecoveryCodes(userId);
  await logEvent(userId, "RECOVERY_CODES_REGENERATED");
  return codes;
}

export async function recoveryCodesLeft(userId: string): Promise<number> {
  const rows = await db
    .select({ id: recoveryCodes.id })
    .from(recoveryCodes)
    .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)));
  return rows.length;
}

export async function setEmailOtp(user: { id: string; emailVerifiedAt: Date | null }, enabled: boolean) {
  if (enabled) requireVerifiedEmail(user);
  await db.update(users).set({ emailOtpEnabled: enabled, updatedAt: new Date() }).where(eq(users.id, user.id));
  await logEvent(user.id, enabled ? "EMAIL_CODES_ENABLED" : "EMAIL_CODES_DISABLED");
}

/** Called after the password check. Returns the challenge only when a second factor is required. */
export async function beginChallengeIfNeeded(user: {
  id: string;
  email: string;
  totpEnabled: boolean;
  emailOtpEnabled: boolean;
  emailVerifiedAt: Date | null;
}) {
  const methods: MfaMethod[] = [];
  if (user.totpEnabled) methods.push("totp", "recovery");
  if (user.emailOtpEnabled && user.emailVerifiedAt) methods.push("email");
  if (methods.length === 0) return null;
  const challenge = await issueToken(user.id, "mfa_challenge");
  return { challenge, methods };
}

async function loadChallenge(challenge: string) {
  if (!challenge || challenge.length < 16) return null;
  const [row] = await db
    .select()
    .from(emailTokens)
    .where(
      and(
        eq(emailTokens.type, "mfa_challenge"),
        eq(emailTokens.tokenHash, hashSecret(challenge)),
        isNull(emailTokens.usedAt),
        gt(emailTokens.expiresAt, new Date())
      )
    )
    .limit(1);
  if (!row || row.attempts >= MAX_ATTEMPTS) return null;
  return row;
}

/** Emails a six-digit code for an open challenge. Needs a verified email. */
export async function sendEmailCode(challenge: string) {
  const ch = await loadChallenge(challenge);
  if (!ch) throw new UnauthorizedError("This sign-in attempt has expired. Log in again.");
  const [user] = await db.select().from(users).where(eq(users.id, ch.userId));
  if (!user || !user.emailOtpEnabled) throw new ForbiddenError("Emailed codes are not turned on for this account.");
  requireVerifiedEmail(user);
  const code = randomCode();
  await issueToken(user.id, "email_otp", { raw: code, hashInput: (c) => codeHash(user.id, c) });
  await sendMail(otpMail(user.email, code));
}

/** Verifies the second factor for a challenge. Returns the user id; throws on failure (5 tries max). */
export async function completeChallenge(challenge: string, method: MfaMethod, code: string): Promise<string> {
  const ch = await loadChallenge(challenge);
  if (!ch) throw new UnauthorizedError("This sign-in attempt has expired. Log in again.");
  const fail = async (): Promise<never> => {
    const attempts = ch.attempts + 1;
    await db
      .update(emailTokens)
      .set({ attempts, usedAt: attempts >= MAX_ATTEMPTS ? new Date() : null })
      .where(eq(emailTokens.id, ch.id));
    throw new UnauthorizedError(attempts >= MAX_ATTEMPTS ? "Too many wrong codes. Log in again." : "That code is not valid.");
  };

  const [user] = await db.select().from(users).where(eq(users.id, ch.userId));
  if (!user) return fail();
  const clean = (code ?? "").trim();

  if (method === "totp") {
    if (!user.totpEnabled || !user.totpSecretEnc) return fail();
    const step = verifyTotp(decrypt(user.totpSecretEnc), clean);
    if (step === null || (user.totpLastStep !== null && step <= user.totpLastStep)) return fail();
    await db.update(users).set({ totpLastStep: step }).where(eq(users.id, user.id));
  } else if (method === "email") {
    if (!user.emailOtpEnabled || !user.emailVerifiedAt) return fail();
    const used = await db
      .update(emailTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(emailTokens.userId, user.id),
          eq(emailTokens.type, "email_otp"),
          eq(emailTokens.tokenHash, codeHash(user.id, clean)),
          isNull(emailTokens.usedAt),
          gt(emailTokens.expiresAt, new Date())
        )
      )
      .returning({ id: emailTokens.id });
    if (used.length === 0) return fail();
  } else {
    const used = await db
      .update(recoveryCodes)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(recoveryCodes.userId, user.id),
          eq(recoveryCodes.codeHash, codeHash(user.id, clean.toLowerCase())),
          isNull(recoveryCodes.usedAt)
        )
      )
      .returning({ id: recoveryCodes.id });
    if (used.length === 0) return fail();
    await logEvent(user.id, "RECOVERY_CODE_USED");
  }

  await db.update(emailTokens).set({ usedAt: new Date() }).where(eq(emailTokens.id, ch.id));
  return user.id;
}

