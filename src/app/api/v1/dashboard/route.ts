import { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { getDashboard } from "@/server/services/dashboard";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    return ok(await getDashboard(user));
  } catch (error) {
    return createErrorResponse(error);
  }
}
