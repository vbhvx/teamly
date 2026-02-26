import { db } from "@/db/client";
import { tasks, workspaceMemberships, workspaces } from "@/db/schema";
import { generateId } from "@/lib/id";
import { logActivity } from "@/server/services/audit";
import { assertCanCreateWorkspace } from "@/server/services/usage";
import { getTemplate } from "@/server/templates";
import { NotFoundError } from "@/server/errors/app-error";

/** Creates a workspace owned by the user, optionally filled from a template. Enforces the plan's workspace limit. */
export async function createWorkspaceFor(userId: string, name: string, templateKey?: string | null) {
  const template = templateKey ? getTemplate(templateKey) : undefined;
  if (templateKey && !template) throw new NotFoundError("Unknown template.");
  await assertCanCreateWorkspace(userId);

  const workspaceId = generateId("ws");
  const ws = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(workspaces)
      .values({ id: workspaceId, name, createdBy: userId, createdAt: new Date(), updatedAt: new Date() })
      .returning();
    await tx.insert(workspaceMemberships).values({
      id: generateId("wm"),
      workspaceId: row.id,
      userId,
      role: "owner",
      joinedAt: new Date(),
    });
    if (template) {
      await tx.insert(tasks).values(
        template.tasks.map((t) => ({
          id: generateId("task"),
          workspaceId: row.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          createdBy: userId,
        }))
      );
    }
    return row;
  });

  await logActivity({
    workspaceId: ws.id,
    actorId: userId,
    action: "WORKSPACE_CREATED",
    changeSummary: { name: ws.name, ...(template ? { template: template.key } : {}) },
  });
  return ws;
}
