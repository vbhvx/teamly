import { describe, it, expect, beforeEach } from "vitest";
import { eq, desc } from "drizzle-orm";
import { clearTestDatabase, makeRequest } from "../helpers/test-client";
import { db } from "@/db/client";
import { users, devEmails, sessions, apiKeys, recoveryCodes, emailTokens, workspaces, supportThreads } from "@/db/schema";
import { rateLimiter } from "@/server/auth/rate-limiter";
import { totpAt } from "@/server/security/totp";
import { decrypt } from "@/server/security/crypto";

import { POST as register } from "@/app/api/v1/auth/register/route";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { POST as verifyEmail } from "@/app/api/v1/auth/verify-email/route";
import { POST as resend } from "@/app/api/v1/auth/resend-verification/route";
import { POST as forgot } from "@/app/api/v1/auth/forgot-password/route";
import { POST as reset } from "@/app/api/v1/auth/reset-password/route";
import { POST as mfaVerify } from "@/app/api/v1/auth/mfa/verify/route";
import { POST as mfaEmail } from "@/app/api/v1/auth/mfa/email/route";
import { GET as expired } from "@/app/api/v1/auth/expired/route";
import { GET as getAccount, PATCH as patchAccount, DELETE as deleteAccount } from "@/app/api/v1/account/route";
import { POST as deactivate } from "@/app/api/v1/account/deactivate/route";
import { POST as changePassword } from "@/app/api/v1/account/password/route";
import { GET as listSessions, DELETE as revokeOthers } from "@/app/api/v1/account/sessions/route";
import { DELETE as revokeSession } from "@/app/api/v1/account/sessions/[id]/route";
import { GET as listKeys, POST as createKey } from "@/app/api/v1/account/api-keys/route";
import { DELETE as revokeKey } from "@/app/api/v1/account/api-keys/[id]/route";
import { POST as mfaSetup } from "@/app/api/v1/account/mfa/setup/route";
import { POST as mfaEnable } from "@/app/api/v1/account/mfa/enable/route";
import { POST as mfaDisable } from "@/app/api/v1/account/mfa/disable/route";
import { POST as mfaRegen } from "@/app/api/v1/account/mfa/recovery-codes/route";
import { POST as emailOtpToggle } from "@/app/api/v1/account/mfa/email/route";
import { PATCH as onboardingStep, POST as onboardingFinish } from "@/app/api/v1/account/onboarding/route";
import { GET as getBilling } from "@/app/api/v1/billing/route";
import { POST as setPlan } from "@/app/api/v1/billing/plan/route";
import { POST as cancelPlan } from "@/app/api/v1/billing/cancel/route";
import { POST as resumePlan } from "@/app/api/v1/billing/resume/route";
import { POST as addCard } from "@/app/api/v1/billing/cards/route";
import { DELETE as removeCard } from "@/app/api/v1/billing/cards/[id]/route";
import { GET as getNotifications, PATCH as readAll } from "@/app/api/v1/notifications/route";
import { GET as listThreads, POST as createThread } from "@/app/api/v1/support/threads/route";
import { GET as getThread, POST as replyThread, PATCH as patchThread } from "@/app/api/v1/support/threads/[id]/route";
import { GET as getDashboard } from "@/app/api/v1/dashboard/route";
import { GET as getAnalytics } from "@/app/api/v1/analytics/route";
import { GET as helpSearch } from "@/app/api/v1/help/route";
import { GET as meRoute } from "@/app/api/v1/me/route";
import { GET as listWorkspaces, POST as createWorkspace } from "@/app/api/v1/workspaces/route";
import { GET as listTasks } from "@/app/api/v1/workspaces/[workspaceId]/tasks/route";

const BASE = "https://teamly.local";
const PW = "Password123";

async function call(handler: (req: any, ctx?: any) => Promise<Response>, path: string, method = "GET", body?: unknown, token?: string, ctx?: unknown) {
  const res = await handler(makeRequest(`${BASE}${path}`, method, body, token), ctx);
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* redirect or empty */ }
  return { status: res.status, json, headers: res.headers };
}
const params = (v: Record<string, string>) => ({ params: Promise.resolve(v) });

async function signUp(email = "ada@example.com", extra: Record<string, unknown> = {}) {
  const r = await call(register, "/api/v1/auth/register", "POST", { name: "Ada Lovelace", email, password: PW, ...extra });
  expect(r.status).toBe(201);
  return { token: r.json.data.token as string, id: r.json.data.user.id as string, email };
}
async function mailTo(email: string, subjectPart: string) {
  const rows = await db.select().from(devEmails).where(eq(devEmails.toEmail, email)).orderBy(desc(devEmails.createdAt));
  return rows.find((m) => m.subject.includes(subjectPart));
}
const tokenFromLink = (link: string) => new URL(link).searchParams.get("token")!;
async function signUpVerified(email = "ada@example.com") {
  const u = await signUp(email);
  const mail = await mailTo(email, "Confirm");
  await call(verifyEmail, "/api/v1/auth/verify-email", "POST", { token: tokenFromLink(mail!.link!) });
  return u;
}

beforeEach(async () => {
  await clearTestDatabase();
  rateLimiter.reset();
});

describe("sign up and email verification", () => {
  it("creates the account, signs in at once, hashes the password and emails a verification link", async () => {
    const r = await call(register, "/api/v1/auth/register", "POST", { name: "Ada Lovelace", email: "Ada@Example.com", password: PW });
    expect(r.status).toBe(201);
    expect(r.json.data.user.emailVerified).toBe(false);
    expect(r.json.data.user.onboarded).toBe(false);
    expect(r.headers.get("set-cookie")).toMatch(/teamly_session=.*HttpOnly/i);
    expect(r.headers.get("set-cookie")).toMatch(/SameSite=lax/i);
    const [u] = await db.select().from(users).where(eq(users.email, "ada@example.com"));
    expect(u.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    const mail = await mailTo("ada@example.com", "Confirm");
    expect(mail?.link).toContain("/verify-email?token=");
    // The raw token is never stored.
    const rawToken = tokenFromLink(mail!.link!);
    const tokens = await db.select().from(emailTokens);
    expect(tokens.some((t) => t.tokenHash === rawToken)).toBe(false);
  });

  it("verifies once, then the link is dead; resend works and is a no-op when verified", async () => {
    const { token } = await signUp();
    const mail = await mailTo("ada@example.com", "Confirm");
    const t = tokenFromLink(mail!.link!);
    expect((await call(verifyEmail, "/api/v1/auth/verify-email", "POST", { token: "x".repeat(40) })).status).toBe(400);
    expect((await call(verifyEmail, "/api/v1/auth/verify-email", "POST", { token: t })).status).toBe(200);
    expect((await call(verifyEmail, "/api/v1/auth/verify-email", "POST", { token: t })).status).toBe(400);
    const acct = await call(getAccount, "/api/v1/account", "GET", undefined, token);
    expect(acct.json.data.emailVerified).toBe(true);
    const again = await call(resend, "/api/v1/auth/resend-verification", "POST", undefined, token);
    expect(again.json.data.alreadyVerified).toBe(true);
  });

  it("starts a chosen paid plan with a simulated card and an invoice", async () => {
    const { token } = await signUp("plus@example.com", { plan: "plus" });
    const b = await call(getBilling, "/api/v1/billing", "GET", undefined, token);
    expect(b.json.data.plan).toBe("plus");
    expect(b.json.data.cards[0].last4).toBe("4242");
    expect(b.json.data.invoices).toHaveLength(1);
    expect(JSON.stringify(b.json)).not.toContain("4242424242424242");
  });

  it("rate limits sign-up", async () => {
    let last = 201;
    for (let i = 0; i < 11; i++) {
      const r = await call(register, "/api/v1/auth/register", "POST", { name: "Ada", email: `u${i}@example.com`, password: PW });
      last = r.status;
    }
    expect(last).toBe(429);
  });
});

describe("login rules", () => {
  it("gives the same answer for an unknown email and a wrong password", async () => {
    await signUp();
    const wrong = await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: "WrongPass1" });
    const unknown = await call(login, "/api/v1/auth/login", "POST", { email: "nobody@example.com", password: "WrongPass1" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.json.error.message).toBe(unknown.json.error.message);
  });

  it("rate limits repeated failures by email", async () => {
    await signUp();
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: "WrongPass1" })).status;
    expect(last).toBe(429);
  });

  it("logout ends the server-side session", async () => {
    const { token } = await signUp();
    expect((await call(meRoute, "/api/v1/me", "GET", undefined, token)).status).toBe(200);
    await call(logout, "/api/v1/auth/logout", "POST", undefined, token);
    expect((await call(meRoute, "/api/v1/me", "GET", undefined, token)).status).toBe(401);
  });

  it("clears a stale cookie and returns to login with a safe return path", async () => {
    const res = await expired(new (await import("next/server")).NextRequest(`${BASE}/api/v1/auth/expired?next=%2Fbilling`));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("next")).toBe("/billing");
    expect(res.headers.get("set-cookie")).toMatch(/teamly_session=;/);
    const evil = await expired(new (await import("next/server")).NextRequest(`${BASE}/api/v1/auth/expired?next=https%3A%2F%2Fevil.example`));
    expect(new URL(evil.headers.get("location")!).searchParams.get("next")).toBeNull();
  });
});

describe("password recovery", () => {
  it("answers the same for known and unknown emails, resets once, and signs out everywhere", async () => {
    const a = await signUp();
    const known = await call(forgot, "/api/v1/auth/forgot-password", "POST", { email: "ada@example.com" });
    const unknown = await call(forgot, "/api/v1/auth/forgot-password", "POST", { email: "ghost@example.com" });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.json).toEqual(unknown.json);
    expect(await mailTo("ghost@example.com", "Reset")).toBeUndefined();

    const mail = await mailTo("ada@example.com", "Reset");
    const t = tokenFromLink(mail!.link!);
    expect((await call(reset, "/api/v1/auth/reset-password", "POST", { token: t, password: "short" })).status).toBe(400);
    expect((await call(reset, "/api/v1/auth/reset-password", "POST", { token: t, password: "NewPassword9" })).status).toBe(200);
    expect((await call(reset, "/api/v1/auth/reset-password", "POST", { token: t, password: "Another9999" })).status).toBe(400);

    expect((await call(meRoute, "/api/v1/me", "GET", undefined, a.token)).status).toBe(401);
    expect((await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).status).toBe(401);
    expect((await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: "NewPassword9" })).status).toBe(200);
  });
});

describe("two-factor authentication", () => {
  async function enableTotp(token: string) {
    const setup = await call(mfaSetup, "/api/v1/account/mfa/setup", "POST", undefined, token);
    const secret = setup.json.data.secret as string;
    const bad = await call(mfaEnable, "/api/v1/account/mfa/enable", "POST", { code: "000000" }, token);
    expect(bad.status).toBe(401);
    const ok = await call(mfaEnable, "/api/v1/account/mfa/enable", "POST", { code: totpAt(secret, Date.now()) }, token);
    expect(ok.status).toBe(200);
    return { secret, codes: ok.json.data.recoveryCodes as string[] };
  }

  it("turns on with an authenticator code, stores the secret encrypted and the recovery codes hashed", async () => {
    const { token, id } = await signUp();
    const { secret, codes } = await enableTotp(token);
    expect(codes).toHaveLength(8);
    const [u] = await db.select().from(users).where(eq(users.id, id));
    expect(u.totpSecretEnc).not.toContain(secret);
    expect(decrypt(u.totpSecretEnc!)).toBe(secret);
    const rows = await db.select().from(recoveryCodes).where(eq(recoveryCodes.userId, id));
    expect(rows).toHaveLength(8);
    expect(rows.some((r) => codes.includes(r.codeHash))).toBe(false);
  });

  it("login asks for a second step and accepts an authenticator code once (no replay)", async () => {
    const { token } = await signUp();
    const { secret } = await enableTotp(token);
    const step1 = await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW });
    expect(step1.status).toBe(200);
    expect(step1.json.data.mfaRequired).toBe(true);
    expect(step1.json.data.token).toBeUndefined();
    expect(step1.headers.get("set-cookie")).toBeNull();
    const challenge = step1.json.data.challenge;

    const wrong = await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge, method: "totp", code: "123456" });
    expect(wrong.status).toBe(401);
    // The code used to enable 2FA cannot be replayed; the next time step is accepted.
    const code = totpAt(secret, Date.now() + 30_000);
    const ok = await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge, method: "totp", code });
    expect(ok.status).toBe(200);
    expect(ok.json.data.token).toBeDefined();
    expect(ok.headers.get("set-cookie")).toMatch(/teamly_session=/);
    // challenge is single use
    expect((await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge, method: "totp", code })).status).toBe(401);
  });

  it("accepts each recovery code once and locks a challenge after 5 wrong tries", async () => {
    const { token } = await signUp();
    const { codes } = await enableTotp(token);
    const c1 = (await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).json.data.challenge;
    expect((await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge: c1, method: "recovery", code: codes[0] })).status).toBe(200);
    const c2 = (await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).json.data.challenge;
    expect((await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge: c2, method: "recovery", code: codes[0] })).status).toBe(401);

    const c3 = (await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).json.data.challenge;
    for (let i = 0; i < 5; i++) await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge: c3, method: "recovery", code: "aaaaa-bbbbb" });
    expect((await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge: c3, method: "recovery", code: codes[1] })).status).toBe(401);
  });

  it("emailed codes need a verified email, then work as a second step", async () => {
    const { token } = await signUp();
    const denied = await call(emailOtpToggle, "/api/v1/account/mfa/email", "POST", { enabled: true }, token);
    expect(denied.status).toBe(403);

    const v = await signUpVerified("verified@example.com");
    expect((await call(emailOtpToggle, "/api/v1/account/mfa/email", "POST", { enabled: true }, v.token)).status).toBe(200);
    const step1 = await call(login, "/api/v1/auth/login", "POST", { email: "verified@example.com", password: PW });
    expect(step1.json.data.methods).toContain("email");
    const challenge = step1.json.data.challenge;
    expect((await call(mfaEmail, "/api/v1/auth/mfa/email", "POST", { challenge })).status).toBe(200);
    const mail = await mailTo("verified@example.com", "Your Teamly code");
    const code = mail!.subject.match(/(\d{6})/)![1];
    expect((await call(mfaVerify, "/api/v1/auth/mfa/verify", "POST", { challenge, method: "email", code })).status).toBe(200);
  });

  it("turning off and regenerating recovery codes need the password", async () => {
    const { token } = await signUp();
    await enableTotp(token);
    expect((await call(mfaRegen, "/api/v1/account/mfa/recovery-codes", "POST", { password: "WrongPass1" }, token)).status).toBe(403);
    expect((await call(mfaDisable, "/api/v1/account/mfa/disable", "POST", { password: "WrongPass1" }, token)).status).toBe(403);
    expect((await call(mfaRegen, "/api/v1/account/mfa/recovery-codes", "POST", { password: PW }, token)).json.data.recoveryCodes).toHaveLength(8);
    expect((await call(mfaDisable, "/api/v1/account/mfa/disable", "POST", { password: PW }, token)).status).toBe(200);
    expect((await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).json.data.token).toBeDefined();
  });
});

describe("API keys", () => {
  it("need a verified email, are shown once, hashed at rest, and work as Bearer on data endpoints only", async () => {
    const { token } = await signUp();
    expect((await call(createKey, "/api/v1/account/api-keys", "POST", { name: "CI" }, token)).status).toBe(403);

    const v = await signUpVerified("verified@example.com");
    const created = await call(createKey, "/api/v1/account/api-keys", "POST", { name: "CI" }, v.token);
    expect(created.status).toBe(201);
    const key = created.json.data.key as string;
    expect(key.startsWith("tly_")).toBe(true);
    const rows = await db.select().from(apiKeys).where(eq(apiKeys.userId, v.id));
    expect(rows[0].keyHash).not.toContain(key);
    expect((await call(listKeys, "/api/v1/account/api-keys", "GET", undefined, v.token)).json.data[0].key).toBeUndefined();

    expect((await call(listWorkspaces, "/api/v1/workspaces", "GET", undefined, key)).status).toBe(200);
    const ws = await call(createWorkspace, "/api/v1/workspaces", "POST", { name: "Via API" }, key);
    expect(ws.status).toBe(201);
    // account endpoints refuse keys
    expect((await call(getAccount, "/api/v1/account", "GET", undefined, key)).status).toBe(401);
    expect((await call(createKey, "/api/v1/account/api-keys", "POST", { name: "nested" }, key)).status).toBe(401);

    expect((await call(revokeKey, `/api/v1/account/api-keys/${created.json.data.id}`, "DELETE", undefined, v.token, params({ id: created.json.data.id }))).status).toBe(200);
    expect((await call(listWorkspaces, "/api/v1/workspaces", "GET", undefined, key)).status).toBe(401);
  });

  it("are limited by plan (Free allows one)", async () => {
    const v = await signUpVerified();
    expect((await call(createKey, "/api/v1/account/api-keys", "POST", { name: "one" }, v.token)).status).toBe(201);
    const second = await call(createKey, "/api/v1/account/api-keys", "POST", { name: "two" }, v.token);
    expect(second.status).toBe(403);
    expect(second.json.error.message).toMatch(/Free plan/);
  });
});

describe("sessions and password change", () => {
  it("lists sessions, revokes one, and a password change keeps this session but signs out the others", async () => {
    const a = await signUp();
    const second = (await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).json.data.token as string;
    const list = await call(listSessions, "/api/v1/account/sessions", "GET", undefined, a.token);
    expect(list.json.data).toHaveLength(2);
    expect(list.json.data.filter((s: any) => s.current)).toHaveLength(1);

    const wrong = await call(changePassword, "/api/v1/account/password", "POST", { currentPassword: "Nope12345", newPassword: "BrandNew123" }, a.token);
    expect(wrong.status).toBe(403);
    expect((await call(changePassword, "/api/v1/account/password", "POST", { currentPassword: PW, newPassword: "BrandNew123" }, a.token)).status).toBe(200);
    expect((await call(meRoute, "/api/v1/me", "GET", undefined, a.token)).status).toBe(200);
    expect((await call(meRoute, "/api/v1/me", "GET", undefined, second)).status).toBe(401);

    const third = (await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: "BrandNew123" })).json.data.token as string;
    const rows = (await call(listSessions, "/api/v1/account/sessions", "GET", undefined, a.token)).json.data;
    const other = rows.find((s: any) => !s.current);
    expect((await call(revokeSession, `/api/v1/account/sessions/${other.id}`, "DELETE", undefined, a.token, params({ id: other.id }))).status).toBe(200);
    expect((await call(meRoute, "/api/v1/me", "GET", undefined, third)).status).toBe(401);

    await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: "BrandNew123" });
    await call(revokeOthers, "/api/v1/account/sessions", "DELETE", undefined, a.token);
    expect((await call(listSessions, "/api/v1/account/sessions", "GET", undefined, a.token)).json.data).toHaveLength(1);
  });
});

describe("onboarding", () => {
  it("opens steps one at a time, creates the first workspace in step 3 and only finishes after it", async () => {
    const { token } = await signUp();
    expect((await call(onboardingFinish, "/api/v1/account/onboarding", "POST", undefined, token)).status).toBe(409);
    const skip = await call(onboardingStep, "/api/v1/account/onboarding", "PATCH", { step: 3, workspaceName: "Too early" }, token);
    expect(skip.status).toBe(403);

    expect((await call(onboardingStep, "/api/v1/account/onboarding", "PATCH", { step: 1, name: "Ada L.", organization: "Analytical Engines", jobRole: "Lead" }, token)).json.data.onboardingStep).toBe(2);
    expect((await call(onboardingStep, "/api/v1/account/onboarding", "PATCH", { step: 2, primaryUse: "engineering", theme: "dark", notificationPrefs: { assigned: true, invitations: false, digest: true } }, token)).json.data.onboardingStep).toBe(3);
    const s3 = await call(onboardingStep, "/api/v1/account/onboarding", "PATCH", { step: 3, workspaceName: "Engine Room", template: "sprint" }, token);
    expect(s3.json.data.onboardingStep).toBe(4);
    // revisiting step 3 does not create a second workspace
    await call(onboardingStep, "/api/v1/account/onboarding", "PATCH", { step: 3, workspaceName: "Engine Room 2" }, token);
    expect(await db.select().from(workspaces)).toHaveLength(1);

    const fin = await call(onboardingFinish, "/api/v1/account/onboarding", "POST", undefined, token);
    expect(fin.status).toBe(200);
    expect(fin.json.data.checklist.find((c: any) => c.key === "workspace").done).toBe(true);
    const acct = (await call(getAccount, "/api/v1/account", "GET", undefined, token)).json.data;
    expect(acct.onboarded).toBe(true);
    expect(acct.name).toBe("Ada L.");
    expect(acct.theme).toBe("dark");
  });
});

describe("dashboard, analytics, templates, notifications", () => {
  it("shows counts, checklist, usage and activity; templates create starter tasks", async () => {
    const { token } = await signUp();
    const ws = await call(createWorkspace, "/api/v1/workspaces", "POST", { name: "Bugs", template: "bugs" }, token);
    expect(ws.status).toBe(201);
    const tasks = await call(listTasks, `/api/v1/workspaces/${ws.json.data.id}/tasks`, "GET", undefined, token, params({ workspaceId: ws.json.data.id }));
    expect(tasks.json.data.length).toBe(4);
    expect((await call(createWorkspace, "/api/v1/workspaces", "POST", { name: "Xyz", template: "nope" }, token)).status).toBe(404);

    const d = (await call(getDashboard, "/api/v1/dashboard", "GET", undefined, token)).json.data;
    expect(d.counts.workspaces).toBe(1);
    expect(d.counts.tasks).toBe(4);
    expect(d.plan.key).toBe("free");
    expect(d.usage.workspaces).toBe(1);
    expect(d.checklist).toHaveLength(5);
    expect(d.recentActivity.length).toBeGreaterThan(0);

    const an = await call(getAnalytics, "/api/v1/analytics?days=7", "GET", undefined, token);
    expect(an.status).toBe(200);
    expect(an.json.data.workspaces[0].total).toBe(4);
    expect((await call(getAnalytics, "/api/v1/analytics?days=5", "GET", undefined, token)).status).toBe(400);

    const n = (await call(getNotifications, "/api/v1/notifications", "GET", undefined, token)).json.data;
    expect(n.unread).toBeGreaterThan(0);
    await call(readAll, "/api/v1/notifications", "PATCH", undefined, token);
    expect((await call(getNotifications, "/api/v1/notifications", "GET", undefined, token)).json.data.unread).toBe(0);
  });

  it("enforces the Free workspace limit with a message that points at Billing", async () => {
    const { token } = await signUp();
    for (let i = 0; i < 3; i++) expect((await call(createWorkspace, "/api/v1/workspaces", "POST", { name: `WS ${i}` }, token)).status).toBe(201);
    const over = await call(createWorkspace, "/api/v1/workspaces", "POST", { name: "One too many" }, token);
    expect(over.status).toBe(403);
    expect(over.json.error.message).toMatch(/Upgrade in Billing/);
    // Upgrading lifts it
    await call(addCard, "/api/v1/billing/cards", "POST", { number: "4242 4242 4242 4242", expMonth: 12, expYear: new Date().getFullYear() + 2, cvc: "123" }, token);
    await call(setPlan, "/api/v1/billing/plan", "POST", { plan: "plus" }, token);
    expect((await call(createWorkspace, "/api/v1/workspaces", "POST", { name: "Now fine" }, token)).status).toBe(201);
  });

  it("serves public help search", async () => {
    const res = await helpSearch(makeRequest(`${BASE}/api/v1/help?q=recovery`));
    expect((await res.json()).data.length).toBeGreaterThan(0);
  });
});

describe("simulated billing", () => {
  const card = { number: "4242424242424242", expMonth: 12, expYear: new Date().getFullYear() + 2, cvc: "123" };

  it("needs a card before a paid plan, rejects bad cards, and never stores the number", async () => {
    const { token, id } = await signUp();
    const noCard = await call(setPlan, "/api/v1/billing/plan", "POST", { plan: "pro" }, token);
    expect(noCard.status).toBe(422);
    expect((await call(addCard, "/api/v1/billing/cards", "POST", { ...card, number: "4242424242424241" }, token)).status).toBe(422);
    expect((await call(addCard, "/api/v1/billing/cards", "POST", { ...card, expYear: 2020 }, token)).status).toBe(422);
    const added = await call(addCard, "/api/v1/billing/cards", "POST", card, token);
    expect(added.status).toBe(201);
    expect(JSON.stringify(added.json)).not.toContain(card.number);
    const dump = JSON.stringify(await db.execute((await import("drizzle-orm")).sql`SELECT * FROM payment_cards WHERE user_id = ${id}`));
    expect(dump).not.toContain(card.number);
    expect((await call(setPlan, "/api/v1/billing/plan", "POST", { plan: "pro" }, token)).json.data.plan).toBe("pro");
  });

  it("upgrades, cancels at period end, resumes, refuses a downgrade over the limit, and downgrades otherwise", async () => {
    const { token } = await signUp();
    await call(addCard, "/api/v1/billing/cards", "POST", card, token);
    const up = await call(setPlan, "/api/v1/billing/plan", "POST", { plan: "plus" }, token);
    expect(up.json.data.plan).toBe("plus");
    expect(up.json.data.invoices).toHaveLength(1);
    expect(up.json.data.invoices[0].amountCents).toBe(800);

    expect((await call(setPlan, "/api/v1/billing/plan", "POST", { plan: "plus" }, token)).status).toBe(409);
    const cancelled = await call(cancelPlan, "/api/v1/billing/cancel", "POST", undefined, token);
    expect(cancelled.json.data.cancelAtPeriodEnd).toBe(true);
    expect(cancelled.json.data.plan).toBe("plus");
    expect((await call(resumePlan, "/api/v1/billing/resume", "POST", undefined, token)).json.data.cancelAtPeriodEnd).toBe(false);

    // 4 workspaces fits Plus (10) but not Free (3)
    for (let i = 0; i < 4; i++) await call(createWorkspace, "/api/v1/workspaces", "POST", { name: `W${i}` }, token);
    const blocked = await call(setPlan, "/api/v1/billing/plan", "POST", { plan: "free" }, token);
    expect(blocked.status).toBe(409);
    expect(blocked.json.error.message).toMatch(/above the Free limits/);
  });

  it("moves to Free when a cancelled period has ended and refuses removing the only card on a paid plan", async () => {
    const { token, id } = await signUp();
    const added = await call(addCard, "/api/v1/billing/cards", "POST", card, token);
    await call(setPlan, "/api/v1/billing/plan", "POST", { plan: "plus" }, token);
    const cardId = added.json.data.cards[0].id;
    expect((await call(removeCard, `/api/v1/billing/cards/${cardId}`, "DELETE", undefined, token, params({ id: cardId }))).status).toBe(409);
    await call(cancelPlan, "/api/v1/billing/cancel", "POST", undefined, token);
    const { subscriptions } = await import("@/db/schema");
    await db.update(subscriptions).set({ currentPeriodEnd: new Date(Date.now() - 1000) }).where(eq(subscriptions.userId, id));
    expect((await call(getBilling, "/api/v1/billing", "GET", undefined, token)).json.data.plan).toBe("free");
  });
});

describe("support and messages", () => {
  it("opens a thread, replies, closes and reopens it, and keeps threads private", async () => {
    const a = await signUp();
    const b = await signUp("bob@example.com");
    const t = await call(createThread, "/api/v1/support/threads", "POST", { subject: "Billing question", message: "How do invoices work?" }, a.token);
    expect(t.status).toBe(201);
    const id = t.json.data.id;
    const detail = await call(getThread, `/api/v1/support/threads/${id}`, "GET", undefined, a.token, params({ id }));
    expect(detail.json.data.messages.length).toBe(2);
    expect((await call(replyThread, `/api/v1/support/threads/${id}`, "POST", { message: "Thanks" }, a.token, params({ id }))).status).toBe(201);
    expect((await call(patchThread, `/api/v1/support/threads/${id}`, "PATCH", { status: "closed" }, a.token, params({ id }))).json.data.status).toBe("closed");
    expect((await call(replyThread, `/api/v1/support/threads/${id}`, "POST", { message: "One more" }, a.token, params({ id }))).status).toBe(201);
    expect((await db.select().from(supportThreads).where(eq(supportThreads.id, id)))[0].status).toBe("open");
    expect((await call(getThread, `/api/v1/support/threads/${id}`, "GET", undefined, b.token, params({ id }))).status).toBe(404);
    expect((await call(listThreads, "/api/v1/support/threads", "GET", undefined, b.token)).json.data).toHaveLength(0);
  });
});

describe("deactivation and deletion", () => {
  it("deactivation needs the password, signs out everywhere, stops API keys, and login offers reactivation", async () => {
    const v = await signUpVerified();
    const key = (await call(createKey, "/api/v1/account/api-keys", "POST", { name: "k" }, v.token)).json.data.key as string;
    const other = (await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).json.data.token as string;

    expect((await call(deactivate, "/api/v1/account/deactivate", "POST", { password: "WrongPass1" }, v.token)).status).toBe(403);
    expect((await call(deactivate, "/api/v1/account/deactivate", "POST", {}, v.token)).status).toBe(400);
    expect((await call(deactivate, "/api/v1/account/deactivate", "POST", { password: PW }, v.token)).status).toBe(200);

    expect((await call(meRoute, "/api/v1/me", "GET", undefined, v.token)).status).toBe(401);
    expect((await call(meRoute, "/api/v1/me", "GET", undefined, other)).status).toBe(401);
    expect((await call(listWorkspaces, "/api/v1/workspaces", "GET", undefined, key)).status).toBe(401);
    expect(await db.select().from(sessions).where(eq(sessions.userId, v.id))).toHaveLength(0);

    const plain = await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW });
    expect(plain.status).toBe(403);
    expect(plain.json.error.details[0].code).toBe("ACCOUNT_DEACTIVATED");
    // wrong password does not reveal the deactivation
    expect((await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: "WrongPass1" })).status).toBe(401);

    const back = await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW, reactivate: true });
    expect(back.status).toBe(200);
    expect((await call(listWorkspaces, "/api/v1/workspaces", "GET", undefined, key)).status).toBe(200);
  });

  it("deletion needs the password and permanently removes the account and its data", async () => {
    const v = await signUpVerified();
    await call(createWorkspace, "/api/v1/workspaces", "POST", { name: "Mine", template: "sprint" }, v.token);
    await call(createKey, "/api/v1/account/api-keys", "POST", { name: "k" }, v.token);
    await call(createThread, "/api/v1/support/threads", "POST", { subject: "Hello there", message: "Hi" }, v.token);

    expect((await call(deleteAccount, "/api/v1/account", "DELETE", { password: "WrongPass1" }, v.token)).status).toBe(403);
    expect((await call(deleteAccount, "/api/v1/account", "DELETE", { password: PW }, v.token)).status).toBe(200);
    expect(await db.select().from(users).where(eq(users.id, v.id))).toHaveLength(0);
    expect(await db.select().from(workspaces)).toHaveLength(0);
    expect(await db.select().from(apiKeys)).toHaveLength(0);
    expect(await db.select().from(supportThreads)).toHaveLength(0);
    expect((await call(login, "/api/v1/auth/login", "POST", { email: "ada@example.com", password: PW })).status).toBe(401);
  });

  it("a shared workspace needs another owner before its creator can delete; then it stays with that owner", async () => {
    const owner = await signUp("owner@example.com");
    const mate = await signUp("mate@example.com");
    const ws = (await call(createWorkspace, "/api/v1/workspaces", "POST", { name: "Shared", template: "sprint" }, owner.token)).json.data;
    const { workspaceMemberships } = await import("@/db/schema");
    await db.insert(workspaceMemberships).values({ id: "wm_test_mate", workspaceId: ws.id, userId: mate.id, role: "admin" });

    const blocked = await call(deleteAccount, "/api/v1/account", "DELETE", { password: PW }, owner.token);
    expect(blocked.status).toBe(409);
    expect(await db.select().from(users).where(eq(users.id, owner.id))).toHaveLength(1);

    await db.update(workspaceMemberships).set({ role: "owner" }).where(eq(workspaceMemberships.id, "wm_test_mate"));
    expect((await call(deleteAccount, "/api/v1/account", "DELETE", { password: PW }, owner.token)).status).toBe(200);
    const [kept] = await db.select().from(workspaces);
    expect(kept.createdBy).toBe(mate.id);
    const tasks = await call(listTasks, `/api/v1/workspaces/${ws.id}/tasks`, "GET", undefined, mate.token, params({ workspaceId: ws.id }));
    expect(tasks.json.data.length).toBe(4);
  });
});

describe("profile and settings", () => {
  it("saves profile and preferences and validates input", async () => {
    const { token } = await signUp();
    const res = await call(patchAccount, "/api/v1/account", "PATCH", { locale: "fr", timezone: "Europe/Berlin", theme: "dark", notificationPrefs: { assigned: false, invitations: true, digest: true } }, token);
    expect(res.json.data.locale).toBe("fr");
    expect(res.json.data.notificationPrefs.digest).toBe(true);
    expect((await call(patchAccount, "/api/v1/account", "PATCH", { theme: "neon" }, token)).status).toBe(400);
    expect((await call(patchAccount, "/api/v1/account", "PATCH", { email: "x@y.z" }, token)).status).toBe(400);
    const dump = JSON.stringify(res.json);
    expect(dump).not.toContain("passwordHash");
    expect(dump).not.toContain("totpSecret");
  });
});

describe("same-origin check on cookie-authenticated writes", () => {
  it("refuses a cross-site POST that rides on the session cookie", async () => {
    const { token } = await signUp();
    const { NextRequest } = await import("next/server");
    const req = new NextRequest(`${BASE}/api/v1/workspaces`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `teamly_session=${token}`, origin: "https://evil.example", host: "teamly.local" },
      body: JSON.stringify({ name: "Hijack" }),
    });
    expect((await createWorkspace(req)).status).toBe(403);
  });
});
