import { ok } from "@/server/api/helpers";
import { TEMPLATES } from "@/server/templates";

/** Public: workspace templates. */
export async function GET() {
  return ok(TEMPLATES.map((t) => ({ key: t.key, name: t.name, description: t.description, taskCount: t.tasks.length, tasks: t.tasks.map((x) => x.title) })));
}
