import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { apiKeys, users } from "@/db/schema";
import { hashSecret, randomToken } from "@/server/security/crypto";
import { generateId } from "@/lib/id";
import type { AuthenticatedUser } from "./session";

export const API_KEY_PREFIX = "tly_";

export function generateApiKey(): { raw: string; prefix: string; hash: string } {
  const raw = `${API_KEY_PREFIX}${randomToken(24)}`;
  return { raw, prefix: raw.slice(0, 10), hash: hashSecret(raw) };
}

export async function createApiKeyRow(userId: string, name: string) {
  const key = generateApiKey();
  const id = generateId("key");
  await db.insert(apiKeys).values({ id, userId, name, prefix: key.prefix, keyHash: key.hash });
  return { id, name, prefix: key.prefix, key: key.raw };
}

/**
 * API keys act as their owner on the data endpoints. They stop working when revoked, when the account is
 * deactivated, or when the owner's email is not verified.
 */
export async function verifyApiKey(raw: string): Promise<AuthenticatedUser | null> {
  const rows = await db
    .select({
      keyId: apiKeys.id,
      lastUsedAt: apiKeys.lastUsedAt,
      user: {
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        emailVerifiedAt: users.emailVerifiedAt,
        onboardedAt: users.onboardedAt,
        status: users.status,
      },
    })
    .from(apiKeys)
    .innerJoin(users, eq(apiKeys.userId, users.id))
    .where(and(eq(apiKeys.keyHash, hashSecret(raw)), isNull(apiKeys.revokedAt)))
    .limit(1);
  const row = rows[0];
  if (!row || row.user.status !== "active" || !row.user.emailVerifiedAt) return null;
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.keyId));
  }
  return { ...row.user, via: "apikey" };
}
