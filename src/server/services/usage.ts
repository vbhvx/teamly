import { and, count, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { apiKeys, subscriptions, tasks, workspaceInvitations, workspaceMemberships, workspaces } from "@/db/schema";
import { LIMIT_LABEL, PLANS, planOf, withinLimit, type LimitKey, type PlanKey } from "@/server/plans";
import { ForbiddenError } from "@/server/errors/app-error";

export async function getPlanKey(userId: string): Promise<PlanKey> {
  const [row] = await db.select({ plan: subscriptions.plan }).from(subscriptions).where(eq(subscriptions.userId, userId));
  return planOf(row?.plan).key;
}

function limitError(plan: PlanKey, key: LimitKey) {
  const max = PLANS[plan].limits[key];
  return new ForbiddenError(
    `Your ${PLANS[plan].name} plan allows ${max} ${LIMIT_LABEL[key]}. Upgrade in Billing to add more.`
  );
}

export async function countOwnedWorkspaces(userId: string): Promise<number> {
  const [r] = await db.select({ n: count() }).from(workspaces).where(eq(workspaces.createdBy, userId));
  return r?.n ?? 0;
}

export async function countActiveApiKeys(userId: string): Promise<number> {
  const [r] = await db.select({ n: count() }).from(apiKeys).where(and(eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)));
  return r?.n ?? 0;
}

export async function assertCanCreateWorkspace(userId: string) {
  const plan = await getPlanKey(userId);
  if (!withinLimit(plan, "workspaces", await countOwnedWorkspaces(userId))) throw limitError(plan, "workspaces");
}

export async function assertCanCreateApiKey(userId: string) {
  const plan = await getPlanKey(userId);
  if (!withinLimit(plan, "apiKeys", await countActiveApiKeys(userId))) throw limitError(plan, "apiKeys");
}

async function workspacePlan(workspaceId: string): Promise<PlanKey | null> {
  const [ws] = await db.select({ createdBy: workspaces.createdBy }).from(workspaces).where(eq(workspaces.id, workspaceId));
  return ws ? getPlanKey(ws.createdBy) : null;
}

/** Task limit follows the plan of the workspace creator. */
export async function assertCanCreateTask(workspaceId: string) {
  const plan = await workspacePlan(workspaceId);
  if (!plan) return;
  const [r] = await db.select({ n: count() }).from(tasks).where(eq(tasks.workspaceId, workspaceId));
  if (!withinLimit(plan, "tasks", r?.n ?? 0)) throw limitError(plan, "tasks");
}

/** Members limit counts current members plus open invitations. `includePending` is false when accepting. */
export async function assertCanAddMember(workspaceId: string, includePending: boolean) {
  const plan = await workspacePlan(workspaceId);
  if (!plan) return;
  const [m] = await db.select({ n: count() }).from(workspaceMemberships).where(eq(workspaceMemberships.workspaceId, workspaceId));
  let total = m?.n ?? 0;
  if (includePending) {
    const [p] = await db
      .select({ n: count() })
      .from(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.workspaceId, workspaceId),
          isNull(workspaceInvitations.acceptedAt),
          gt(workspaceInvitations.expiresAt, new Date())
        )
      );
    total += p?.n ?? 0;
  }
  if (!withinLimit(plan, "members", total)) throw limitError(plan, "members");
}

export interface UsageSnapshot {
  workspaces: number;
  members: number; // largest membership count across owned workspaces
  tasks: number; // largest task count across owned workspaces
  apiKeys: number;
}

export async function getUsage(userId: string): Promise<UsageSnapshot> {
  const [w, k, mem, tk] = await Promise.all([
    countOwnedWorkspaces(userId),
    countActiveApiKeys(userId),
    db.execute(sql`
      SELECT COALESCE(MAX(c), 0)::int AS n FROM (
        SELECT COUNT(*) AS c FROM workspace_memberships m
        JOIN workspaces w ON w.id = m.workspace_id WHERE w.created_by = ${userId} GROUP BY m.workspace_id
      ) t`),
    db.execute(sql`
      SELECT COALESCE(MAX(c), 0)::int AS n FROM (
        SELECT COUNT(*) AS c FROM tasks t
        JOIN workspaces w ON w.id = t.workspace_id WHERE w.created_by = ${userId} GROUP BY t.workspace_id
      ) t`),
  ]);
  return {
    workspaces: w,
    apiKeys: k,
    members: Number((mem.rows[0] as { n: number }).n),
    tasks: Number((tk.rows[0] as { n: number }).n),
  };
}

/** Limits that current usage already exceeds on the given plan (used to refuse downgrades). */
export function usageExceeds(plan: PlanKey, usage: UsageSnapshot): LimitKey[] {
  return (Object.keys(PLANS[plan].limits) as LimitKey[]).filter((k) => {
    const max = PLANS[plan].limits[k];
    return max !== null && usage[k] > max;
  });
}
