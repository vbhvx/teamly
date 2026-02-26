import { NextRequest } from "next/server";
import { verifyEmailSchema } from "@/server/validation";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse, ValidationError } from "@/server/errors/app-error";
import { clientIp, ok, readBody } from "@/server/api/helpers";
import { verifyEmail } from "@/server/services/account";

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`verify:${clientIp(req)}`, 20, 60000);
    const { token } = await readBody(req, verifyEmailSchema);
    if (!(await verifyEmail(token))) {
      throw new ValidationError("This verification link is invalid or has expired. Request a new one from the app.");
    }
    return ok({ verified: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
