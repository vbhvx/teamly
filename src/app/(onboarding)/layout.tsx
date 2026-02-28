import { redirect } from "next/navigation";
import { requirePageUser } from "@/server/auth/page-session";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  if (user.onboardedAt) redirect("/dashboard");
  return <>{children}</>;
}
