import { NextResponse, type NextRequest } from "next/server";
import { isProtectedPath } from "@/lib/paths";
import { SESSION_COOKIE_NAME } from "@/server/auth/cookie-name";

/**
 * Edge gate. It only does cheap checks; the real session, onboarding and account-status checks run in the
 * layouts, which can reach the database.
 *  - state-changing /api calls from another origin are refused (defence in depth on top of SameSite=Lax cookies);
 *    Bearer callers (API keys, scripts) are exempt because they do not use ambient cookies;
 *  - protected pages without a session cookie go to /login?next=<page>.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const usesBearer = req.headers.get("authorization")?.startsWith("Bearer ");
    if (origin && !usesBearer) {
      let sameOrigin = false;
      try {
        sameOrigin = new URL(origin).host === req.headers.get("host");
      } catch {
        sameOrigin = false;
      }
      if (!sameOrigin) {
        return NextResponse.json(
          { error: { code: "FORBIDDEN", message: "Cross-site request refused" } },
          { status: 403 }
        );
      }
    }
    return NextResponse.next();
  }

  if (isProtectedPath(pathname) && !req.cookies.get(SESSION_COOKIE_NAME)) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  // Layouts read the requested path from this header to build the login `next` link.
  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname + search);
  return NextResponse.next({ request: { headers } });
}

// Everything except Next internals and files with an extension (static assets, landing HTML, icons).
export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
