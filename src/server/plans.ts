export type PlanKey = "free" | "plus" | "pro";
export type LimitKey = "workspaces" | "members" | "tasks" | "apiKeys";

export interface Plan {
  key: PlanKey;
  name: string;
  priceCents: number;
  blurb: string;
  /** null means unlimited. `members` and `tasks` are per workspace. Limits are usage limits, not feature gates. */
  limits: Record<LimitKey, number | null>;
  features: string[];
}

export const PLANS: Record<PlanKey, Plan> = {
  free: {
    key: "free",
    name: "Free",
    priceCents: 0,
    blurb: "For a small team getting started.",
    limits: { workspaces: 3, members: 10, tasks: 100, apiKeys: 1 },
    features: ["3 workspaces", "10 members per workspace", "100 tasks per workspace", "1 API key"],
  },
  plus: {
    key: "plus",
    name: "Plus",
    priceCents: 800,
    blurb: "For teams running several projects.",
    limits: { workspaces: 10, members: 50, tasks: 2000, apiKeys: 5 },
    features: ["10 workspaces", "50 members per workspace", "2,000 tasks per workspace", "5 API keys"],
  },
  pro: {
    key: "pro",
    name: "Pro",
    priceCents: 2000,
    blurb: "No limits on workspaces, members or tasks.",
    limits: { workspaces: null, members: null, tasks: null, apiKeys: 25 },
    features: ["Unlimited workspaces", "Unlimited members", "Unlimited tasks", "25 API keys", "Priority support"],
  },
};

export const PLAN_ORDER: PlanKey[] = ["free", "plus", "pro"];

export const isPlanKey = (v: unknown): v is PlanKey => typeof v === "string" && v in PLANS;
export const planOf = (key: string | null | undefined): Plan => (isPlanKey(key) ? PLANS[key] : PLANS.free);

export const LIMIT_LABEL: Record<LimitKey, string> = {
  workspaces: "workspaces",
  members: "members in this workspace",
  tasks: "tasks in this workspace",
  apiKeys: "API keys",
};

/** Pure check used by the services and unit tests. */
export function withinLimit(plan: PlanKey, key: LimitKey, current: number): boolean {
  const max = PLANS[plan].limits[key];
  return max === null || current < max;
}

export const formatPrice = (cents: number) =>
  cents === 0 ? "$0" : `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
