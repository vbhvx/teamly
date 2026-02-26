import { NextRequest } from "next/server";
import { desc, eq, gt, and } from "drizzle-orm";
import { db } from "@/db/client";
import { sessions } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { revokeAllSessions } from "@/server/auth/session";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { logEvent } from "@/server/services/account";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const rows = await db
      .select({
        id: sessions.id,
        userAgent: sessions.userAgent,
        ip: sessions.ip,
        createdAt: sessions.createdAt,
        lastActiveAt: sessions.lastActiveAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, user.id), gt(sessions.expiresAt, new Date())))
      .orderBy(desc(sessions.lastActiveAt));
    return ok(rows.map((r) => ({ ...r, current: r.id === user.sessionId })));
  } catch (error) {
    return createErrorResponse(error);
  }
}

/** Revoke every other session. */
export async function DELETE(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    await revokeAllSessions(user.id, user.sessionId);
    await logEvent(user.id, "SESSIONS_REVOKED", "All other sessions");
    return ok({ revoked: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
