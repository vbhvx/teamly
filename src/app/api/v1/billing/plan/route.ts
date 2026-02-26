import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { planSchema } from "@/server/validation";
import { changePlan, getBilling } from "@/server/services/billing";

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const { plan } = await readBody(req, planSchema);
    await changePlan(user.id, plan);
    return ok(await getBilling(user.id));
  } catch (error) {
    return createErrorResponse(error);
  }
}
