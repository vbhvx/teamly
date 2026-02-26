import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { requireSession } from "@/server/auth/middleware";
import { createErrorResponse, ConflictError, ForbiddenError } from "@/server/errors/app-error";
import { ok, readBody } from "@/server/api/helpers";
import { onboardingStepSchema } from "@/server/validation";
import { logEvent, notify } from "@/server/services/account";
import { createWorkspaceFor } from "@/server/services/workspaces";
import { getChecklist } from "@/server/services/dashboard";

/** Saves one onboarding step. Steps open one at a time: step N needs steps before it saved. */
export async function PATCH(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const input = await readBody(req, onboardingStepSchema);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    if (input.step > row.onboardingStep) throw new ForbiddenError("Finish the earlier steps first.");

    const next = Math.max(row.onboardingStep, input.step + 1);
    if (input.step === 1) {
      await db
        .update(users)
        .set({ name: input.name, organization: input.organization ?? null, jobRole: input.jobRole ?? null, onboardingStep: next, updatedAt: new Date() })
        .where(eq(users.id, user.id));
    } else if (input.step === 2) {
      await db
        .update(users)
        .set({ primaryUse: input.primaryUse, theme: input.theme, notificationPrefs: input.notificationPrefs, onboardingStep: next, updatedAt: new Date() })
        .where(eq(users.id, user.id));
    } else {
      // Step 3 creates the first workspace once; revisiting it does not create another.
      if (row.onboardingStep <= 3) {
        const ws = await createWorkspaceFor(user.id, input.workspaceName, input.template ?? null);
        await notify(user.id, "workspace", `Workspace "${ws.name}" is ready`, undefined, `/workspaces/${ws.id}`);
      }
      await db.update(users).set({ onboardingStep: next, updatedAt: new Date() }).where(eq(users.id, user.id));
    }
    return ok({ onboardingStep: next });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/** Finishes onboarding. Needs steps 1 to 3 saved. Returns the launch checklist. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    if (row.onboardingStep < 4) throw new ConflictError("Complete steps 1 to 3 before finishing onboarding.");
    if (!row.onboardedAt) {
      await db.update(users).set({ onboardedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, user.id));
      await logEvent(user.id, "ONBOARDING_FINISHED");
    }
    return ok({ onboarded: true, checklist: await getChecklist(row) });
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireSession(req);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    return ok({ step: row.onboardingStep, onboarded: !!row.onboardedAt, checklist: await getChecklist(row) });
  } catch (error) {
    return createErrorResponse(error);
  }
}
