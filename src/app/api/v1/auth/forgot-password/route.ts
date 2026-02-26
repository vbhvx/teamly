import { NextRequest } from "next/server";
import { forgotPasswordSchema } from "@/server/validation";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse } from "@/server/errors/app-error";
import { clientIp, ok, readBody } from "@/server/api/helpers";
import { requestPasswordReset } from "@/server/services/account";

/** Always answers the same way, whether or not the email has an account. */
export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`forgot:${clientIp(req)}`, 10, 60000);
    const { email } = await readBody(req, forgotPasswordSchema);
    enforceRateLimit(`forgot-email:${email}`, 3, 10 * 60000);
    await requestPasswordReset(email);
    return ok({ message: "If that email has an account, a reset link is on its way." });
  } catch (error) {
    return createErrorResponse(error);
  }
}
