import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody, clearSessionCookie } from "@/server/api/helpers";
import { passwordConfirmSchema, profileSchema } from "@/server/validation";
import { logEvent } from "@/server/services/account";
import { accountView } from "@/server/services/account-view";
import { deleteAccount } from "@/server/services/lifecycle";
import { NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    return ok(await accountView(user.id));
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const input = await readBody(req, profileSchema);
    await db.update(users).set({ ...input, updatedAt: new Date() }).where(eq(users.id, user.id));
    await logEvent(user.id, "PROFILE_UPDATED", Object.keys(input).join(", "));
    return ok(await accountView(user.id));
  } catch (error) {
    return createErrorResponse(error);
  }
}

/** Permanent deletion. Needs the password. */
export async function DELETE(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const { password } = await readBody(req, passwordConfirmSchema);
    await deleteAccount(user.id, password);
    const res = NextResponse.json({ data: { deleted: true } });
    clearSessionCookie(res);
    return res;
  } catch (error) {
    return createErrorResponse(error);
  }
}
