import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/server/auth/middleware";
import { db } from "@/db/client";
import { workspaces, workspaceMemberships } from "@/db/schema";
import { createWorkspaceFor } from "@/server/services/workspaces";
import { createWorkspaceSchema } from "@/server/validation";
import { createErrorResponse } from "@/server/errors/app-error";
import { eq, desc } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);

    const userWorkspaces = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        role: workspaceMemberships.role,
        createdBy: workspaces.createdBy,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
      })
      .from(workspaceMemberships)
      .innerJoin(workspaces, eq(workspaceMemberships.workspaceId, workspaces.id))
      .where(eq(workspaceMemberships.userId, user.id))
      .orderBy(desc(workspaces.createdAt));

    return NextResponse.json(
      {
        data: userWorkspaces,
      },
      { status: 200 }
    );
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);

    const body = await req.json();
    const validated = createWorkspaceSchema.parse(body);

    const newWorkspace = await createWorkspaceFor(user.id, validated.name, validated.template);

    return NextResponse.json(
      {
        data: {
          ...newWorkspace,
          role: "owner",
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return createErrorResponse(error);
  }
}

