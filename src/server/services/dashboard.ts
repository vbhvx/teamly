import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  notifications, supportThreads, taskActivities, tasks, workspaceInvitations, workspaceMemberships, workspaces, apiKeys,
} from "@/db/schema";
import { PLANS, type PlanKey } from "@/server/plans";
import { getUsage, getPlanKey } from "@/server/services/usage";

export interface ChecklistItem { key: string; label: string; done: boolean; href: string }

/** The launch checklist, derived from real data so it cannot drift. */
export async function getChecklist(user: { id: string; emailVerifiedAt: Date | null }): Promise<ChecklistItem[]> {
  const [ws, inv, tk, key] = await Promise.all([
    db.select({ n: count() }).from(workspaces).where(eq(workspaces.createdBy, user.id)),
    db.select({ n: count() }).from(workspaceInvitations).where(eq(workspaceInvitations.createdBy, user.id)),
    db.select({ n: count() }).from(tasks).where(eq(tasks.createdBy, user.id)),
    db.select({ n: count() }).from(apiKeys).where(eq(apiKeys.userId, user.id)),
  ]);
  return [
    { key: "workspace", label: "Create a workspace", done: (ws[0]?.n ?? 0) > 0, href: "/templates" },
    { key: "verify", label: "Verify your email", done: !!user.emailVerifiedAt, href: "/security" },
    { key: "invite", label: "Invite a teammate", done: (inv[0]?.n ?? 0) > 0, href: "/dashboard" },
    { key: "task", label: "Create your first task", done: (tk[0]?.n ?? 0) > 0, href: "/dashboard" },
    { key: "apikey", label: "Create an API key", done: (key[0]?.n ?? 0) > 0, href: "/security" },
  ];
}

export async function getDashboard(user: { id: string; emailVerifiedAt: Date | null }) {
  const memberships = await db
    .select({ workspaceId: workspaceMemberships.workspaceId })
    .from(workspaceMemberships)
    .where(eq(workspaceMemberships.userId, user.id));
  const wsIds = memberships.map((m) => m.workspaceId);

  const [statusRows, unread, openThreads, recent, plan, usage, checklist] = await Promise.all([
    wsIds.length
      ? db.select({ status: tasks.status, n: count() }).from(tasks).where(inArray(tasks.workspaceId, wsIds)).groupBy(tasks.status)
      : Promise.resolve([] as Array<{ status: string; n: number }>),
    db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
    db.select({ n: count() }).from(supportThreads).where(and(eq(supportThreads.userId, user.id), eq(supportThreads.status, "open"))),
    wsIds.length
      ? db
          .select({
            id: taskActivities.id,
            action: taskActivities.action,
            workspaceId: taskActivities.workspaceId,
            workspaceName: workspaces.name,
            createdAt: taskActivities.createdAt,
          })
          .from(taskActivities)
          .innerJoin(workspaces, eq(taskActivities.workspaceId, workspaces.id))
          .where(inArray(taskActivities.workspaceId, wsIds))
          .orderBy(desc(taskActivities.createdAt))
          .limit(8)
      : Promise.resolve([]),
    getPlanKey(user.id),
    getUsage(user.id),
    getChecklist(user),
  ]);

  const byStatus: Record<string, number> = { todo: 0, in_progress: 0, blocked: 0, done: 0 };
  for (const r of statusRows) byStatus[r.status] = Number(r.n);
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  return {
    counts: {
      workspaces: wsIds.length,
      tasks: total,
      openTasks: total - byStatus.done,
      doneTasks: byStatus.done,
      unreadNotifications: unread[0]?.n ?? 0,
      openConversations: openThreads[0]?.n ?? 0,
    },
    byStatus,
    plan: { key: plan as PlanKey, name: PLANS[plan].name, limits: PLANS[plan].limits },
    usage,
    checklist,
    recentActivity: recent,
  };
}

/** Tasks created and completed per day over the window, across the user's workspaces. */
export async function getAnalytics(userId: string, days: number) {
  const since = new Date(Date.now() - days * 24 * 60 * 60_000);
  const created = await db.execute(sql`
    SELECT to_char(date_trunc('day', t.created_at), 'YYYY-MM-DD') AS day, COUNT(*)::int AS n
    FROM tasks t JOIN workspace_memberships m ON m.workspace_id = t.workspace_id AND m.user_id = ${userId}
    WHERE t.created_at >= ${since} GROUP BY 1 ORDER BY 1`);
  const done = await db.execute(sql`
    SELECT to_char(date_trunc('day', t.updated_at), 'YYYY-MM-DD') AS day, COUNT(*)::int AS n
    FROM tasks t JOIN workspace_memberships m ON m.workspace_id = t.workspace_id AND m.user_id = ${userId}
    WHERE t.status = 'done' AND t.updated_at >= ${since} GROUP BY 1 ORDER BY 1`);
  const overdue = await db.execute(sql`
    SELECT COUNT(*)::int AS n FROM tasks t JOIN workspace_memberships m ON m.workspace_id = t.workspace_id AND m.user_id = ${userId}
    WHERE t.status <> 'done' AND t.due_at IS NOT NULL AND t.due_at < now()`);
  const perWorkspace = await db.execute(sql`
    SELECT w.id, w.name,
      COUNT(t.id)::int AS total,
      COUNT(t.id) FILTER (WHERE t.status = 'done')::int AS done,
      COUNT(t.id) FILTER (WHERE t.status = 'blocked')::int AS blocked
    FROM workspaces w
    JOIN workspace_memberships m ON m.workspace_id = w.id AND m.user_id = ${userId}
    LEFT JOIN tasks t ON t.workspace_id = w.id
    GROUP BY w.id, w.name ORDER BY w.name`);
  return {
    days,
    created: created.rows as Array<{ day: string; n: number }>,
    completed: done.rows as Array<{ day: string; n: number }>,
    overdue: Number((overdue.rows[0] as { n: number }).n),
    workspaces: perWorkspace.rows as Array<{ id: string; name: string; total: number; done: number; blocked: number }>,
  };
}
