import { NextRequest } from "next/server";
import { z } from "zod";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { setEmailOtp } from "@/server/services/mfa";

/** Turn emailed sign-in codes on or off. Turning on needs a verified email. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const { enabled } = await readBody(req, z.object({ enabled: z.boolean() }).strict());
    await setEmailOtp(user, enabled);
    return ok({ emailOtpEnabled: enabled });
  } catch (error) {
    return createErrorResponse(error);
  }
}
