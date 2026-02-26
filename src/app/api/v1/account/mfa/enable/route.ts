import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { codeSchema } from "@/server/validation";
import { enableTotp } from "@/server/services/mfa";

/** Confirms the authenticator code, turns 2FA on and returns the recovery codes once. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    enforceRateLimit(`mfa-enable:${user.id}`, 10, 10 * 60000);
    const { code } = await readBody(req, codeSchema);
    return ok({ recoveryCodes: await enableTotp(user.id, code) });
  } catch (error) {
    return createErrorResponse(error);
  }
}
