import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { listEvents } from "@/server/services/account";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    return ok(await listEvents(user.id));
  } catch (error) {
    return createErrorResponse(error);
  }
}
