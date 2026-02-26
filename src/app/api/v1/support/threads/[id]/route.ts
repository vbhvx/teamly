import { NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { supportMessages, supportThreads } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse, NotFoundError } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { supportReplySchema } from "@/server/validation";
import { generateId } from "@/lib/id";

type Ctx = { params: Promise<{ id: string }> };

async function ownThread(userId: string, id: string) {
  const [t] = await db.select().from(supportThreads).where(and(eq(supportThreads.id, id), eq(supportThreads.userId, userId)));
  if (!t) throw new NotFoundError("Conversation not found.");
  return t;
}

export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireSession(req);
    const thread = await ownThread(user.id, (await params).id);
    const messages = await db.select().from(supportMessages).where(eq(supportMessages.threadId, thread.id)).orderBy(asc(supportMessages.createdAt));
    return ok({ thread, messages });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/** Reply. Replying to a closed conversation reopens it. */
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireSession(req);
    const thread = await ownThread(user.id, (await params).id);
    const { message } = await readBody(req, supportReplySchema);
    await db.insert(supportMessages).values({ id: generateId("msg"), threadId: thread.id, author: "user", body: message });
    await db.update(supportThreads).set({ status: "open", updatedAt: new Date() }).where(eq(supportThreads.id, thread.id));
    return ok({ sent: true }, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireSession(req);
    const thread = await ownThread(user.id, (await params).id);
    const { status } = await readBody(req, z.object({ status: z.enum(["open", "closed"]) }).strict());
    await db.update(supportThreads).set({ status, updatedAt: new Date() }).where(eq(supportThreads.id, thread.id));
    return ok({ status });
  } catch (error) {
    return createErrorResponse(error);
  }
}
