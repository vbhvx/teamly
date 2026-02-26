import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { loginSchema } from "@/server/validation";
import { verifyPassword, hashPassword, createSession, clientInfo } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { AppError, createErrorResponse, UnauthorizedError } from "@/server/errors/app-error";
import { eq } from "drizzle-orm";
import { clientIp, publicUser, readBody, setSessionCookie } from "@/server/api/helpers";
import { beginChallengeIfNeeded } from "@/server/services/mfa";
import { logEvent } from "@/server/services/account";
import { reactivateAccount } from "@/server/services/lifecycle";

// Compared against when the email is unknown so response time does not reveal whether an account exists.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-password-1"));

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    enforceRateLimit(`login:${ip}`, 15, 60000);

    const validated = await readBody(req, loginSchema);
    enforceRateLimit(`login-email:${validated.email}`, 10, 60000);

    const [user] = await db.select().from(users).where(eq(users.email, validated.email)).limit(1);

    // Generic failure message to prevent email enumeration
    const genericAuthError = new UnauthorizedError("Invalid email or password.");

    if (!user) {
      await verifyPassword(validated.password, await getDummyHash());
      throw genericAuthError;
    }
    if (!(await verifyPassword(validated.password, user.passwordHash))) {
      throw genericAuthError;
    }

    // Only someone who knows the password learns the account is deactivated; login never reactivates silently.
    if (user.status === "deactivated") {
      if (!validated.reactivate) {
        throw new AppError("This account is deactivated. Reactivate it to log in.", "FORBIDDEN", 403, [
          { code: "ACCOUNT_DEACTIVATED" },
        ]);
      }
    }

    const challenge = await beginChallengeIfNeeded(user);
    if (challenge) {
      return NextResponse.json({ data: { mfaRequired: true, ...challenge } }, { status: 200 });
    }

    if (user.status === "deactivated") await reactivateAccount(user.id);

    const { token, expiresAt } = await createSession(user.id, clientInfo(req));
    await logEvent(user.id, "LOGIN");

    const response = NextResponse.json(
      { data: { user: publicUser(user), token } },
      { status: 200 }
    );
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    return createErrorResponse(error);
  }
}
