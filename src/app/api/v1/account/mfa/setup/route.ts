import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { startTotpSetup } from "@/server/services/mfa";

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    return ok(await startTotpSetup(user));
  } catch (error) {
    return createErrorResponse(error);
  }
}
