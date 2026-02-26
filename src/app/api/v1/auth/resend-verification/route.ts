import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { sendVerificationEmail } from "@/server/services/account";

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    enforceRateLimit(`resend:${user.id}`, 3, 10 * 60000);
    if (user.emailVerifiedAt) return ok({ message: "Your email is already verified.", alreadyVerified: true });
    await sendVerificationEmail(user);
    return ok({ message: "Verification email sent." });
  } catch (error) {
    return createErrorResponse(error);
  }
}
