import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { changePasswordSchema } from "@/server/validation";
import { changePassword } from "@/server/services/account";

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    enforceRateLimit(`pwchange:${user.id}`, 5, 10 * 60000);
    const { currentPassword, newPassword } = await readBody(req, changePasswordSchema);
    await changePassword(user.id, currentPassword, newPassword, user.sessionId);
    return ok({ message: "Password changed. Other devices were signed out." });
  } catch (error) {
    return createErrorResponse(error);
  }
}
