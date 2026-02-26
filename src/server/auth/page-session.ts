import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME } from "./cookie-name";
import { validateSessionToken, type AuthenticatedUser } from "./session";

/** Server-component session lookup (real database check). Returns null when signed out or the session is stale. */
export async function getPageUser(): Promise<{ user: AuthenticatedUser; hadCookie: boolean } | { user: null; hadCookie: boolean }> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return { user: null, hadCookie: false };
  const result = await validateSessionToken(token);
  return { user: result?.user ?? null, hadCookie: true };
}

/** Layout gate for signed-in pages: stale cookie is cleared via /api/v1/auth/expired, then login with a return path. */
export async function requirePageUser(): Promise<AuthenticatedUser> {
  const { user, hadCookie } = await getPageUser();
  if (user) return user;
  const path = (await headers()).get("x-pathname") ?? "";
  const next = path ? `?next=${encodeURIComponent(path)}` : "";
  redirect(hadCookie ? `/api/v1/auth/expired${next}` : `/login${next}`);
}
