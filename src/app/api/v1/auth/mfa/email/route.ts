import { NextRequest } from "next/server";
import { mfaChallengeSchema } from "@/server/validation";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse } from "@/server/errors/app-error";
import { clientIp, ok, readBody } from "@/server/api/helpers";
import { sendEmailCode } from "@/server/services/mfa";

/** Emails a six-digit sign-in code for an open challenge. Needs a verified email. */
export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`mfa-email:${clientIp(req)}`, 5, 60000);
    const { challenge } = await readBody(req, mfaChallengeSchema);
    await sendEmailCode(challenge);
    return ok({ message: "A code was sent to your email." });
  } catch (error) {
    return createErrorResponse(error);
  }
}
