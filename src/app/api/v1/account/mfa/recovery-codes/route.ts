import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { passwordConfirmSchema } from "@/server/validation";
import { regenerateRecoveryCodes } from "@/server/services/mfa";

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const { password } = await readBody(req, passwordConfirmSchema);
    return ok({ recoveryCodes: await regenerateRecoveryCodes(user.id, password) });
  } catch (error) {
    return createErrorResponse(error);
  }
}
