/** Only same-site relative paths are allowed as a post-login return target (blocks open redirects). */
export function safeNext(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n]/.test(value)) {
    return fallback;
  }
  if (value.startsWith("/api/") || value === "/login" || value === "/register") return fallback;
  return value;
}

/** Pages that need a signed-in user. */
export const PROTECTED_PREFIXES = [
  "/dashboard", "/workspaces", "/settings", "/onboarding", "/templates", "/analytics", "/notifications",
  "/messages", "/profile", "/billing", "/security", "/help", "/invitations",
];

export const isProtectedPath = (path: string) =>
  PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
