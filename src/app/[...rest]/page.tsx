import { notFound, redirect } from "next/navigation";
import { getPageUser } from "@/server/auth/page-session";

/** Unknown addresses go to the dashboard (signed in) or login (signed out). Unknown /api paths stay a 404. */
export default async function CatchAll({ params }: { params: Promise<{ rest: string[] }> }) {
  const { rest } = await params;
  if (rest[0] === "api" || rest[0] === "_next") notFound();
  const { user } = await getPageUser();
  redirect(user ? "/dashboard" : "/login");
}
