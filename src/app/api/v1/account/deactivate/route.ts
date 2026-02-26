import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { readBody, clearSessionCookie } from "@/server/api/helpers";
import { passwordConfirmSchema } from "@/server/validation";
import { deactivateAccount } from "@/server/services/lifecycle";

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const { password } = await readBody(req, passwordConfirmSchema);
    await deactivateAccount(user.id, password);
    const res = NextResponse.json({ data: { deactivated: true } });
    clearSessionCookie(res);
    return res;
  } catch (error) {
    return createErrorResponse(error);
  }
}
