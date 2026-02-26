import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { supportMessages, supportThreads } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { supportThreadSchema } from "@/server/validation";
import { generateId } from "@/lib/id";
import { notify } from "@/server/services/account";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const rows = await db.select().from(supportThreads).where(eq(supportThreads.userId, user.id)).orderBy(desc(supportThreads.updatedAt));
    return ok(rows);
  } catch (error) {
    return createErrorResponse(error);
  }
}

/** Opens a support conversation. An automatic acknowledgement is added; no human reply is simulated. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    enforceRateLimit(`support:${user.id}`, 10, 10 * 60000);
    const { subject, message } = await readBody(req, supportThreadSchema);
    const id = generateId("thr");
    await db.insert(supportThreads).values({ id, userId: user.id, subject });
    await db.insert(supportMessages).values([
      { id: generateId("msg"), threadId: id, author: "user", body: message },
      { id: generateId("msg"), threadId: id, author: "support", body: "Thanks, we received your message. This is an automatic acknowledgement; a person will reply here." },
    ]);
    await notify(user.id, "support", "Support request received", subject, "/messages");
    return ok({ id }, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
