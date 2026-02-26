import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { resumePlan, getBilling } from "@/server/services/billing";

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    await resumePlan(user.id);
    return ok(await getBilling(user.id));
  } catch (error) {
    return createErrorResponse(error);
  }
}
