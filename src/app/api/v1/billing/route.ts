import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { getBilling } from "@/server/services/billing";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    return ok(await getBilling(user.id));
  } catch (error) {
    return createErrorResponse(error);
  }
}
