import { redirect } from "next/navigation";
import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { notifications } from "@/db/schema";
import { requirePageUser } from "@/server/auth/page-session";
import { AppShell } from "@/components/AppShell";

/** Gate for every signed-in page: real session check, then unfinished onboarding redirects to /onboarding. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  if (!user.onboardedAt) redirect("/onboarding");
  const [unread] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
  return (
    <AppShell userName={user.name} email={user.email} emailVerified={!!user.emailVerifiedAt} unread={unread?.n ?? 0}>
      {children}
    </AppShell>
  );
}
