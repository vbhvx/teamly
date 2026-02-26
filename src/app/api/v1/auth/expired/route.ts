import { NextRequest, NextResponse } from "next/server";
import { safeNext } from "@/lib/paths";
import { clearSessionCookie } from "@/server/api/helpers";

/** Landing spot for a stale or revoked session cookie: clears it, then sends the user to login with a return path. */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"), "");
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = next ? `?next=${encodeURIComponent(next)}` : "";
  const res = NextResponse.redirect(url);
  clearSessionCookie(res);
  return res;
}
