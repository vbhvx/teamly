import crypto from "crypto";
import bcrypt from "bcryptjs";
import { db } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { eq, and, gt, ne } from "drizzle-orm";
import { generateId } from "@/lib/id";
import type { NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "./cookie-name";
export { SESSION_COOKIE_NAME };
const SESSION_EXPIRY_DAYS = 7;
const BCRYPT_SALT_ROUNDS = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  emailVerifiedAt: Date | null;
  onboardedAt: Date | null;
  status: string;
  /** Server-side session row id (absent for API-key callers). */
  sessionId?: string;
  via?: "session" | "apikey";
}

export interface ClientInfo {
  userAgent?: string | null;
  ip?: string | null;
}

export function clientInfo(req: Request): ClientInfo {
  return {
    userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null,
  };
}

export async function createSession(
  userId: string,
  info: ClientInfo = {}
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_EXPIRY_DAYS);

  await db.insert(sessions).values({
    id: generateId("sess"),
    userId,
    tokenHash,
    userAgent: info.userAgent ?? null,
    ip: info.ip ?? null,
    expiresAt,
    createdAt: new Date(),
    lastActiveAt: new Date(),
  });

  return { token, expiresAt };
}

export async function invalidateSession(token: string): Promise<void> {
  const tokenHash = hashToken(token);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function validateSessionToken(
  token: string
): Promise<{ user: AuthenticatedUser; sessionExpiresAt: Date } | null> {
  if (!token || typeof token !== "string") {
    return null;
  }

  const tokenHash = hashToken(token);
  const now = new Date();

  const result = await db
    .select({
      sessionId: sessions.id,
      sessionExpiresAt: sessions.expiresAt,
      lastActiveAt: sessions.lastActiveAt,
      user: {
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        emailVerifiedAt: users.emailVerifiedAt,
        onboardedAt: users.onboardedAt,
        status: users.status,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  if (!result || result.length === 0) {
    return null;
  }

  const session = result[0];
  // Deactivated accounts have no usable sessions.
  if (session.user.status !== "active") {
    return null;
  }

  // Refresh lastActiveAt at most once a minute
  if (Date.now() - session.lastActiveAt.getTime() > 60_000) {
    await db
      .update(sessions)
      .set({ lastActiveAt: new Date() })
      .where(eq(sessions.id, session.sessionId));
  }

  return {
    user: { ...session.user, sessionId: session.sessionId, via: "session" },
    sessionExpiresAt: session.sessionExpiresAt,
  };
}

export function getSessionCookieOptions(expiresAt: Date) {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

/**
 * Extract token from either Cookie or Authorization header (Bearer <token>)
 */
export function extractTokenFromRequest(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7).trim();
  }

  const cookie = req.cookies.get(SESSION_COOKIE_NAME);
  if (cookie && cookie.value) {
    return cookie.value;
  }

  return null;
}

/** Revoke every session of a user, optionally keeping one (used by password change, reset and deactivation). */
export async function revokeAllSessions(userId: string, exceptSessionId?: string): Promise<void> {
  await db
    .delete(sessions)
    .where(
      exceptSessionId
        ? and(eq(sessions.userId, userId), ne(sessions.id, exceptSessionId))
        : eq(sessions.userId, userId)
    );
}
