import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { accountEvents, emailTokens, notifications, users } from "@/db/schema";
import { generateId } from "@/lib/id";
import { hashPassword, verifyPassword, revokeAllSessions } from "@/server/auth/session";
import { hashSecret, randomToken } from "@/server/security/crypto";
import { sendMail, verifyEmailMail, resetPasswordMail } from "@/server/services/mail";
import { ForbiddenError, ValidationError } from "@/server/errors/app-error";

export type TokenType = "verify_email" | "reset_password" | "email_otp" | "mfa_challenge";

const TTL: Record<TokenType, number> = {
  verify_email: 24 * 60 * 60_000,
  reset_password: 60 * 60_000,
  email_otp: 10 * 60_000,
  mfa_challenge: 10 * 60_000,
};

export async function logEvent(userId: string, action: string, detail?: string) {
  await db.insert(accountEvents).values({ id: generateId("evt"), userId, action, detail: detail ?? null });
}

export async function notify(
  userId: string,
  kind: string,
  title: string,
  body?: string,
  link?: string
) {
  await db
    .insert(notifications)
    .values({ id: generateId("ntf"), userId, kind, title, body: body ?? null, link: link ?? null });
}

/** Creates a single-use token. Older unused tokens of the same type for the user are invalidated. */
export async function issueToken(
  userId: string,
  type: TokenType,
  opts: { raw?: string; hashInput?: (raw: string) => string } = {}
): Promise<string> {
  const raw = opts.raw ?? randomToken(32);
  await db
    .update(emailTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(emailTokens.userId, userId), eq(emailTokens.type, type), isNull(emailTokens.usedAt)));
  await db.insert(emailTokens).values({
    id: generateId("tok"),
    userId,
    type,
    tokenHash: (opts.hashInput ?? hashSecret)(raw),
    expiresAt: new Date(Date.now() + TTL[type]),
  });
  return raw;
}

/** Marks the token used and returns its owner, or null when unknown, used or expired. */
export async function consumeToken(type: TokenType, raw: string): Promise<string | null> {
  if (!raw || raw.length < 16) return null;
  const rows = await db
    .update(emailTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(emailTokens.type, type),
        eq(emailTokens.tokenHash, hashSecret(raw)),
        isNull(emailTokens.usedAt),
        gt(emailTokens.expiresAt, new Date())
      )
    )
    .returning({ userId: emailTokens.userId });
  return rows[0]?.userId ?? null;
}

export async function sendVerificationEmail(user: { id: string; email: string }) {
  const raw = await issueToken(user.id, "verify_email");
  await sendMail(verifyEmailMail(user.email, raw));
}

export async function verifyEmail(raw: string): Promise<boolean> {
  const userId = await consumeToken("verify_email", raw);
  if (!userId) return false;
  await db
    .update(users)
    .set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`, updatedAt: new Date() })
    .where(eq(users.id, userId));
  await logEvent(userId, "EMAIL_VERIFIED");
  await notify(userId, "account", "Email verified", "You can now create API keys and use emailed codes.", "/security");
  return true;
}

/** Same outcome whether or not the email exists (no enumeration). Deactivated accounts can still recover. */
export async function requestPasswordReset(email: string) {
  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.email, email)).limit(1);
  if (!user) return;
  const raw = await issueToken(user.id, "reset_password");
  await sendMail(resetPasswordMail(user.email, raw));
}

export async function resetPassword(raw: string, newPassword: string): Promise<boolean> {
  const userId = await consumeToken("reset_password", raw);
  if (!userId) return false;
  const passwordHash = await hashPassword(newPassword);
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId));
  await revokeAllSessions(userId);
  await logEvent(userId, "PASSWORD_RESET", "Signed out everywhere");
  return true;
}

/** Destructive and sensitive actions re-check the password. */
export async function confirmPassword(userId: string, password: string | undefined): Promise<void> {
  if (!password) throw new ValidationError("Password confirmation is required.");
  const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  if (!row || !(await verifyPassword(password, row.hash))) {
    throw new ForbiddenError("Password confirmation failed.");
  }
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  keepSessionId?: string
) {
  await confirmPassword(userId, currentPassword);
  const passwordHash = await hashPassword(newPassword);
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId));
  await revokeAllSessions(userId, keepSessionId);
  await logEvent(userId, "PASSWORD_CHANGED", "Other sessions signed out");
  await notify(userId, "security", "Password changed", "Other devices were signed out.", "/security");
}

export function requireVerifiedEmail(user: { emailVerifiedAt: Date | null }) {
  if (!user.emailVerifiedAt) {
    throw new ForbiddenError("Verify your email address first. Use the link in your inbox or resend it from the banner.");
  }
}

export async function listEvents(userId: string, limit = 30) {
  return db
    .select({ id: accountEvents.id, action: accountEvents.action, detail: accountEvents.detail, createdAt: accountEvents.createdAt })
    .from(accountEvents)
    .where(eq(accountEvents.userId, userId))
    .orderBy(desc(accountEvents.createdAt))
    .limit(limit);
}

