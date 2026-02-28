import { redirect } from "next/navigation";
import { getPageUser } from "@/server/auth/page-session";

/** Logged-in users never see login, sign-up or recovery pages: they go to the dashboard. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getPageUser();
  if (user) redirect("/dashboard");
  return <>{children}</>;
}
