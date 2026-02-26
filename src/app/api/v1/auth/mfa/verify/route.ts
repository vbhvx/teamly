import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { mfaVerifySchema } from "@/server/validation";
import { createSession, clientInfo } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse } from "@/server/errors/app-error";
import { clientIp, publicUser, readBody, setSessionCookie } from "@/server/api/helpers";
import { completeChallenge } from "@/server/services/mfa";
import { logEvent } from "@/server/services/account";
import { reactivateAccount } from "@/server/services/lifecycle";

/** Second step of login: authenticator code, emailed code or recovery code. Max 5 wrong tries per challenge. */
export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`mfa:${clientIp(req)}`, 20, 60000);
    const { challenge, method, code } = await readBody(req, mfaVerifySchema);
    const userId = await completeChallenge(challenge, method, code);
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    if (user.status === "deactivated") await reactivateAccount(userId);

    const { token, expiresAt } = await createSession(userId, clientInfo(req));
    await logEvent(userId, "LOGIN", `Two-factor: ${method}`);
    const response = NextResponse.json({ data: { user: publicUser(user), token } }, { status: 200 });
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    return createErrorResponse(error);
  }
}
