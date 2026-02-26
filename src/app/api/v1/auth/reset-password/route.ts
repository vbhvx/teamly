import { NextRequest } from "next/server";
import { resetPasswordSchema } from "@/server/validation";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse, ValidationError } from "@/server/errors/app-error";
import { clientIp, ok, readBody } from "@/server/api/helpers";
import { resetPassword } from "@/server/services/account";

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`reset:${clientIp(req)}`, 10, 60000);
    const { token, password } = await readBody(req, resetPasswordSchema);
    if (!(await resetPassword(token, password))) {
      throw new ValidationError("This reset link is invalid or has expired. Request a new one.");
    }
    return ok({ message: "Password updated. You were signed out everywhere; log in with the new password." });
  } catch (error) {
    return createErrorResponse(error);
  }
}
