import { NextRequest } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { apiKeys } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse, NotFoundError } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { logEvent } from "@/server/services/account";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireSession(req);
    const { id } = await params;
    const rows = await db
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, user.id), isNull(apiKeys.revokedAt)))
      .returning({ id: apiKeys.id });
    if (rows.length === 0) throw new NotFoundError("API key not found.");
    await logEvent(user.id, "API_KEY_REVOKED");
    return ok({ revoked: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
