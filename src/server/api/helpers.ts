import { NextRequest, NextResponse } from "next/server";
import type { ZodType, ZodTypeDef } from "zod";
import { SESSION_COOKIE_NAME, getSessionCookieOptions } from "@/server/auth/session";

export const ok = (data: unknown, status = 200) => NextResponse.json({ data }, { status });

export async function readBody<T>(req: NextRequest, schema: ZodType<T, ZodTypeDef, unknown>): Promise<T> {
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  return schema.parse(body);
}

export const clientIp = (req: NextRequest) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local_client";

export function setSessionCookie(res: NextResponse, token: string, expiresAt: Date) {
  res.cookies.set(SESSION_COOKIE_NAME, token, { ...getSessionCookieOptions(expiresAt), value: token });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    path: "/",
    expires: new Date(0),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
}

/** Session user as returned to clients. Never includes secrets. */
export function publicUser(u: {
  id: string; email: string; name: string; createdAt: Date; updatedAt: Date;
  emailVerifiedAt?: Date | null; onboardedAt?: Date | null;
}) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    emailVerified: !!u.emailVerifiedAt,
    onboarded: !!u.onboardedAt,
  };
}
