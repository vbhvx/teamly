import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { invoices, paymentCards, subscriptions } from "@/db/schema";
import { generateId } from "@/lib/id";
import { PLANS, PLAN_ORDER, formatPrice, type PlanKey } from "@/server/plans";
import { getUsage, usageExceeds } from "@/server/services/usage";
import { logEvent, notify } from "@/server/services/account";
import { ConflictError, NotFoundError, UnprocessableEntityError } from "@/server/errors/app-error";

const PERIOD_MS = 30 * 24 * 60 * 60_000;
// Billing is simulated: nothing is charged and card numbers are checked, then discarded.

export async function ensureSubscription(userId: string) {
  let [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
  if (!sub) {
    [sub] = await db.insert(subscriptions).values({ userId, plan: "free" }).onConflictDoNothing().returning();
    if (!sub) [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
  }
  // A cancellation takes effect when the paid period ends.
  if (sub.cancelAtPeriodEnd && sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() <= Date.now()) {
    [sub] = await db
      .update(subscriptions)
      .set({ plan: "free", cancelAtPeriodEnd: false, currentPeriodEnd: null, updatedAt: new Date() })
      .where(eq(subscriptions.userId, userId))
      .returning();
    await logEvent(userId, "PLAN_ENDED", "Moved to Free");
  }
  return sub;
}

export function luhnValid(num: string): boolean {
  if (!/^\d{12,19}$/.test(num)) return false;
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function cardBrand(num: string): string {
  if (/^4/.test(num)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(num)) return "Mastercard";
  if (/^3[47]/.test(num)) return "Amex";
  return "Card";
}

export async function addCard(
  userId: string,
  input: { number: string; expMonth: number; expYear: number; cvc: string }
) {
  const number = input.number.replace(/[\s-]/g, "");
  if (!luhnValid(number)) throw new UnprocessableEntityError("That card number is not valid.", [{ field: "number", code: "INVALID_CARD" }]);
  if (!/^\d{3,4}$/.test(input.cvc)) throw new UnprocessableEntityError("Enter the 3 or 4 digit security code.", [{ field: "cvc", code: "INVALID_CVC" }]);
  const now = new Date();
  const expired =
    input.expYear < now.getFullYear() || (input.expYear === now.getFullYear() && input.expMonth < now.getMonth() + 1);
  if (input.expMonth < 1 || input.expMonth > 12 || expired) {
    throw new UnprocessableEntityError("That card has expired.", [{ field: "expMonth", code: "CARD_EXPIRED" }]);
  }
  const existing = await db.select({ id: paymentCards.id }).from(paymentCards).where(eq(paymentCards.userId, userId));
  const id = generateId("card");
  await db.insert(paymentCards).values({
    id,
    userId,
    brand: cardBrand(number),
    last4: number.slice(-4),
    expMonth: input.expMonth,
    expYear: input.expYear,
    isDefault: existing.length === 0,
  });
  await logEvent(userId, "CARD_ADDED", `${cardBrand(number)} ending ${number.slice(-4)} (simulated)`);
  return id;
}

export async function removeCard(userId: string, cardId: string) {
  const cards = await db.select().from(paymentCards).where(eq(paymentCards.userId, userId));
  const card = cards.find((c) => c.id === cardId);
  if (!card) throw new NotFoundError("Card not found.");
  const sub = await ensureSubscription(userId);
  if (cards.length === 1 && sub.plan !== "free" && !sub.cancelAtPeriodEnd) {
    throw new ConflictError("Cancel your plan or add another card before removing the only card.");
  }
  await db.delete(paymentCards).where(eq(paymentCards.id, cardId));
  if (card.isDefault) {
    const next = cards.find((c) => c.id !== cardId);
    if (next) await db.update(paymentCards).set({ isDefault: true }).where(eq(paymentCards.id, next.id));
  }
}

async function addInvoice(userId: string, plan: PlanKey) {
  const count = (await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.userId, userId))).length;
  await db.insert(invoices).values({
    id: generateId("inv"),
    userId,
    number: `TLY-${String(count + 1).padStart(5, "0")}`,
    description: `Teamly ${PLANS[plan].name}, one month (simulated)`,
    amountCents: PLANS[plan].priceCents,
    status: "paid",
  });
}

export async function changePlan(userId: string, target: PlanKey) {
  const sub = await ensureSubscription(userId);
  const current = sub.plan as PlanKey;
  if (current === target && !sub.cancelAtPeriodEnd) throw new ConflictError(`You are already on the ${PLANS[target].name} plan.`);
  const upgrade = PLAN_ORDER.indexOf(target) > PLAN_ORDER.indexOf(current);
  const cards = await db.select({ id: paymentCards.id }).from(paymentCards).where(eq(paymentCards.userId, userId));

  if (target !== "free" && cards.length === 0) {
    throw new UnprocessableEntityError("Add a payment card first. Billing is simulated: nothing is charged.", [{ code: "CARD_REQUIRED" }]);
  }
  if (!upgrade && current !== target) {
    const over = usageExceeds(target, await getUsage(userId));
    if (over.length > 0) {
      throw new ConflictError(`Your usage is above the ${PLANS[target].name} limits (${over.join(", ")}). Reduce it before downgrading.`);
    }
  }

  const isNewPeriod = target !== "free" && (upgrade || current === "free");
  await db
    .update(subscriptions)
    .set({
      plan: target,
      cancelAtPeriodEnd: false,
      currentPeriodEnd: target === "free" ? null : isNewPeriod ? new Date(Date.now() + PERIOD_MS) : sub.currentPeriodEnd ?? new Date(Date.now() + PERIOD_MS),
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.userId, userId));
  if (isNewPeriod) await addInvoice(userId, target);
  await logEvent(userId, upgrade ? "PLAN_UPGRADED" : "PLAN_CHANGED", `${PLANS[current].name} to ${PLANS[target].name} (simulated)`);
  await notify(userId, "billing", `You are on ${PLANS[target].name}`, `${formatPrice(PLANS[target].priceCents)} a month. Simulated: nothing was charged.`, "/billing");
}

export async function cancelPlan(userId: string) {
  const sub = await ensureSubscription(userId);
  if (sub.plan === "free") throw new ConflictError("The Free plan has nothing to cancel.");
  if (sub.cancelAtPeriodEnd) throw new ConflictError("Your plan is already set to end at the period end.");
  await db.update(subscriptions).set({ cancelAtPeriodEnd: true, updatedAt: new Date() }).where(eq(subscriptions.userId, userId));
  await logEvent(userId, "PLAN_CANCEL_SCHEDULED");
  await notify(userId, "billing", "Plan will end at the period end", "You can resume before then.", "/billing");
}

export async function resumePlan(userId: string) {
  const sub = await ensureSubscription(userId);
  if (!sub.cancelAtPeriodEnd) throw new ConflictError("Your plan is not scheduled to end.");
  await db.update(subscriptions).set({ cancelAtPeriodEnd: false, updatedAt: new Date() }).where(eq(subscriptions.userId, userId));
  await logEvent(userId, "PLAN_RESUMED");
}

export async function getBilling(userId: string) {
  const sub = await ensureSubscription(userId);
  const [cards, invs, usage] = await Promise.all([
    db.select().from(paymentCards).where(eq(paymentCards.userId, userId)),
    db.select().from(invoices).where(eq(invoices.userId, userId)).orderBy(desc(invoices.createdAt)),
    getUsage(userId),
  ]);
  return {
    simulated: true,
    plan: sub.plan,
    status: sub.status,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    currentPeriodEnd: sub.currentPeriodEnd,
    cards,
    invoices: invs,
    usage,
    limits: PLANS[sub.plan as PlanKey].limits,
  };
}
