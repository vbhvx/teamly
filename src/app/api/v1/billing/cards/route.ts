import { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { cardSchema } from "@/server/validation";
import { addCard, getBilling } from "@/server/services/billing";

/** Simulated: the number is checked and discarded; only brand, last four and expiry are stored. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const input = await readBody(req, cardSchema);
    await addCard(user.id, input);
    return ok(await getBilling(user.id), 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
