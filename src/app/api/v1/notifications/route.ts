import { NextRequest } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { notifications } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const rows = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(100);
    return ok({ items: rows, unread: rows.filter((r) => !r.readAt).length });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/** Mark all read. */
export async function PATCH(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    return ok({ marked: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
