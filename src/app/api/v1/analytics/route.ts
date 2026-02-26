import { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth/middleware";
import { createErrorResponse, ValidationError } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { getAnalytics } from "@/server/services/dashboard";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const days = Number(req.nextUrl.searchParams.get("days") ?? 14);
    if (![7, 14, 30, 90].includes(days)) throw new ValidationError("days must be 7, 14, 30 or 90.");
    return ok(await getAnalytics(user.id, days));
  } catch (error) {
    return createErrorResponse(error);
  }
}
