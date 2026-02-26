import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { sessions } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse, NotFoundError } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { logEvent } from "@/server/services/account";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireSession(req);
    const { id } = await params;
    const rows = await db
      .delete(sessions)
      .where(and(eq(sessions.id, id), eq(sessions.userId, user.id)))
      .returning({ id: sessions.id });
    if (rows.length === 0) throw new NotFoundError("Session not found.");
    await logEvent(user.id, "SESSION_REVOKED");
    return ok({ revoked: true, current: id === user.sessionId });
  } catch (error) {
    return createErrorResponse(error);
  }
}
