import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok } from "@/server/api/helpers";
import { getBilling, removeCard } from "@/server/services/billing";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireSession(req);
    const { id } = await params;
    await removeCard(user.id, id);
    return ok(await getBilling(user.id));
  } catch (error) {
    return createErrorResponse(error);
  }
}
