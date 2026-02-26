import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { recoveryCodesLeft } from "@/server/services/mfa";
import { getUsage, getPlanKey } from "@/server/services/usage";
import { PLANS } from "@/server/plans";

export async function accountView(userId: string) {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  const plan = await getPlanKey(userId);
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    organization: u.organization,
    jobRole: u.jobRole,
    primaryUse: u.primaryUse,
    theme: u.theme,
    locale: u.locale,
    timezone: u.timezone,
    notificationPrefs: u.notificationPrefs,
    emailVerified: !!u.emailVerifiedAt,
    onboarded: !!u.onboardedAt,
    onboardingStep: u.onboardingStep,
    totpEnabled: u.totpEnabled,
    emailOtpEnabled: u.emailOtpEnabled,
    recoveryCodesLeft: u.totpEnabled ? await recoveryCodesLeft(userId) : 0,
    plan: { key: plan, name: PLANS[plan].name, limits: PLANS[plan].limits },
    usage: await getUsage(userId),
    createdAt: u.createdAt,
  };
}
