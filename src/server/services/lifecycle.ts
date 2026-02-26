import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { users, workspaceMemberships, workspaces } from "@/db/schema";
import { revokeAllSessions } from "@/server/auth/session";
import { confirmPassword, logEvent } from "@/server/services/account";
import { ConflictError } from "@/server/errors/app-error";

/** Password-confirmed. Signs out everywhere; API keys stop (they check account status); data is kept. */
export async function deactivateAccount(userId: string, password: string) {
  await confirmPassword(userId, password);
  await db
    .update(users)
    .set({ status: "deactivated", deactivatedAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, userId));
  await revokeAllSessions(userId);
  await logEvent(userId, "ACCOUNT_DEACTIVATED");
}

export async function reactivateAccount(userId: string) {
  await db
    .update(users)
    .set({ status: "active", deactivatedAt: null, updatedAt: new Date() })
    .where(eq(users.id, userId));
  await logEvent(userId, "ACCOUNT_REACTIVATED");
}

/**
 * Password-confirmed, permanent. Workspaces the user created that nobody else belongs to are deleted with their
 * tasks. A shared workspace must first have another owner, who then becomes its creator of record. Tasks the user
 * created in workspaces they leave are re-attributed to the workspace's creator. Sessions, API keys, tokens, cards,
 * invoices, notifications and support threads are removed by cascade.
 */
export async function deleteAccount(userId: string, password: string) {
  await confirmPassword(userId, password);

  await db.transaction(async (tx) => {
    const created = await tx.select({ id: workspaces.id, name: workspaces.name }).from(workspaces).where(eq(workspaces.createdBy, userId));
    for (const ws of created) {
      const members = await tx
        .select({ userId: workspaceMemberships.userId, role: workspaceMemberships.role })
        .from(workspaceMemberships)
        .where(eq(workspaceMemberships.workspaceId, ws.id));
      const others = members.filter((m) => m.userId !== userId);
      if (others.length === 0) {
        await tx.delete(workspaces).where(eq(workspaces.id, ws.id));
        continue;
      }
      const nextOwner = others.find((m) => m.role === "owner");
      if (!nextOwner) {
        throw new ConflictError(
          `Workspace "${ws.name}" has other members. Make another member an owner, or remove them, before deleting your account.`
        );
      }
      await tx.update(workspaces).set({ createdBy: nextOwner.userId }).where(eq(workspaces.id, ws.id));
    }
    // Tasks created by this user in workspaces that remain.
    await tx.execute(sql`
      UPDATE tasks SET created_by = w.created_by
      FROM workspaces w
      WHERE tasks.workspace_id = w.id AND tasks.created_by = ${userId} AND w.created_by <> ${userId}`);
    await tx.delete(users).where(eq(users.id, userId));
  });
}
