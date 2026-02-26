import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { apiKeys } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { apiKeyNameSchema } from "@/server/validation";
import { logEvent, notify, requireVerifiedEmail } from "@/server/services/account";
import { assertCanCreateApiKey } from "@/server/services/usage";
import { createApiKeyRow } from "@/server/auth/api-keys";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const rows = await db
      .select({
        id: apiKeys.id, name: apiKeys.name, prefix: apiKeys.prefix,
        lastUsedAt: apiKeys.lastUsedAt, revokedAt: apiKeys.revokedAt, createdAt: apiKeys.createdAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.userId, user.id))
      .orderBy(desc(apiKeys.createdAt));
    return ok(rows);
  } catch (error) {
    return createErrorResponse(error);
  }
}

/** The full key is returned once, here. Only its hash is stored. Needs a verified email. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    requireVerifiedEmail(user);
    const { name } = await readBody(req, apiKeyNameSchema);
    await assertCanCreateApiKey(user.id);
    const created = await createApiKeyRow(user.id, name);
    await logEvent(user.id, "API_KEY_CREATED", name);
    await notify(user.id, "security", "API key created", `"${name}" can now call the Teamly API.`, "/security");
    return ok(created, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
