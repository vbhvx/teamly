import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { base32Encode, totpAt, verifyTotp, generateTotpSecret } from "@/server/security/totp";
import { encrypt, decrypt, hashSecret, safeEqual, randomCode, randomRecoveryCode } from "@/server/security/crypto";
import { PLANS, PLAN_ORDER, withinLimit, planOf, formatPrice } from "@/server/plans";
import { usageExceeds } from "@/server/services/usage";
import { luhnValid, cardBrand } from "@/server/services/billing";
import { safeNext, isProtectedPath } from "@/lib/paths";
import { searchArticles } from "@/server/help-articles";
import { TEMPLATES, getTemplate } from "@/server/templates";
import { middleware } from "@/middleware";

const req = (path: string, init: { method?: string; headers?: Record<string, string>; cookie?: boolean } = {}) =>
  new NextRequest(new URL(path, "https://teamly.local"), {
    method: init.method ?? "GET",
    headers: { host: "teamly.local", ...(init.headers ?? {}), ...(init.cookie ? { cookie: "teamly_session=abc" } : {}) },
  });

describe("TOTP (RFC 6238)", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC 6238 SHA-1 test vectors (last 6 digits)", () => {
    expect(totpAt(secret, 59_000)).toBe("287082");
    expect(totpAt(secret, 1111111109_000)).toBe("081804");
    expect(totpAt(secret, 1234567890_000)).toBe("005924");
  });
  it("accepts one step of drift and returns the matched step", () => {
    const now = 1_700_000_000_000;
    expect(verifyTotp(secret, totpAt(secret, now), now)).toBe(Math.floor(now / 30_000));
    expect(verifyTotp(secret, totpAt(secret, now - 30_000), now)).toBe(Math.floor(now / 30_000) - 1);
    expect(verifyTotp(secret, totpAt(secret, now - 120_000), now)).toBeNull();
    expect(verifyTotp(secret, "abc123", now)).toBeNull();
  });
  it("generates distinct base32 secrets", () => {
    expect(generateTotpSecret()).not.toBe(generateTotpSecret());
  });
});

describe("crypto helpers", () => {
  it("encrypts and decrypts, and rejects tampering", () => {
    const enc = encrypt("JBSWY3DPEHPK3PXP");
    expect(enc).not.toContain("JBSWY3DP");
    expect(decrypt(enc)).toBe("JBSWY3DPEHPK3PXP");
    const [iv, tag, body] = enc.split(".");
    expect(() => decrypt([iv, tag, body.slice(0, -2) + "AA"].join("."))).toThrow();
  });
  it("hashes deterministically and never returns the input", () => {
    expect(hashSecret("abc")).toBe(hashSecret("abc"));
    expect(hashSecret("abc")).not.toContain("abc");
    expect(hashSecret("abc")).not.toBe(hashSecret("abd"));
    expect(safeEqual("a", "a")).toBe(true);
    expect(safeEqual("a", "b")).toBe(false);
  });
  it("makes six-digit codes and recovery codes in the expected shape", () => {
    expect(randomCode()).toMatch(/^\d{6}$/);
    expect(randomRecoveryCode()).toMatch(/^[0-9a-f]{5}-[0-9a-f]{5}$/);
  });
});

describe("plans and limits", () => {
  it("has Free and two paid tiers that differ by usage limits only", () => {
    expect(PLAN_ORDER).toEqual(["free", "plus", "pro"]);
    expect(PLANS.free.priceCents).toBe(0);
    expect(PLANS.plus.priceCents).toBeGreaterThan(0);
    expect(PLANS.pro.priceCents).toBeGreaterThan(PLANS.plus.priceCents);
    expect(formatPrice(800)).toBe("$8");
    expect(planOf("nonsense").key).toBe("free");
  });
  it("enforces limits and treats null as unlimited", () => {
    expect(withinLimit("free", "workspaces", 2)).toBe(true);
    expect(withinLimit("free", "workspaces", 3)).toBe(false);
    expect(withinLimit("pro", "workspaces", 10_000)).toBe(true);
    expect(withinLimit("free", "apiKeys", 1)).toBe(false);
  });
  it("flags limits that usage already exceeds (blocks downgrades)", () => {
    expect(usageExceeds("free", { workspaces: 5, members: 3, tasks: 10, apiKeys: 0 })).toEqual(["workspaces"]);
    expect(usageExceeds("free", { workspaces: 3, members: 10, tasks: 100, apiKeys: 1 })).toEqual([]);
  });
});

describe("billing helpers (simulated)", () => {
  it("validates card numbers with Luhn and detects the brand", () => {
    expect(luhnValid("4242424242424242")).toBe(true);
    expect(luhnValid("4242424242424241")).toBe(false);
    expect(luhnValid("abcd")).toBe(false);
    expect(cardBrand("4242424242424242")).toBe("Visa");
    expect(cardBrand("5555555555554444")).toBe("Mastercard");
  });
});

describe("return paths and protected pages", () => {
  it("only allows same-site relative return paths", () => {
    expect(safeNext("/workspaces/ws_1?tab=members")).toBe("/workspaces/ws_1?tab=members");
    expect(safeNext("https://evil.example")).toBe("/dashboard");
    expect(safeNext("//evil.example")).toBe("/dashboard");
    expect(safeNext("/\\evil.example")).toBe("/dashboard");
    expect(safeNext("/api/v1/account")).toBe("/dashboard");
    expect(safeNext("/login")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });
  it("lists the app pages as protected and the public pages as open", () => {
    for (const p of ["/dashboard", "/workspaces/ws_1", "/billing", "/security", "/onboarding", "/settings", "/invitations/accept"]) {
      expect(isProtectedPath(p)).toBe(true);
    }
    for (const p of ["/", "/login", "/register", "/pricing", "/explore", "/about", "/contact", "/guide", "/docs", "/forgot-password"]) {
      expect(isProtectedPath(p)).toBe(false);
    }
  });
});

describe("edge middleware rules", () => {
  it("sends a logged-out visitor on a protected page to login with a return path", () => {
    const res = middleware(req("/workspaces/ws_1?tab=members"));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("next")).toBe("/workspaces/ws_1?tab=members");
  });
  it("lets a visitor with a session cookie through and exposes the path to layouts", () => {
    const res = middleware(req("/dashboard", { cookie: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-request-x-pathname")).toBe("/dashboard");
  });
  it("leaves public pages open", () => {
    expect(middleware(req("/pricing")).status).toBe(200);
    expect(middleware(req("/login")).status).toBe(200);
  });
  it("refuses cross-origin state-changing API calls but allows same-origin and Bearer calls", () => {
    const cross = middleware(req("/api/v1/account/password", { method: "POST", headers: { origin: "https://evil.example" }, cookie: true }));
    expect(cross.status).toBe(403);
    const same = middleware(req("/api/v1/account/password", { method: "POST", headers: { origin: "https://teamly.local" }, cookie: true }));
    expect(same.status).toBe(200);
    const bearer = middleware(req("/api/v1/workspaces", { method: "POST", headers: { origin: "https://evil.example", authorization: "Bearer tly_x" } }));
    expect(bearer.status).toBe(200);
    expect(middleware(req("/api/v1/workspaces", { method: "GET", headers: { origin: "https://evil.example" } })).status).toBe(200);
  });
});

describe("content", () => {
  it("searches help articles", () => {
    expect(searchArticles("recovery").some((a) => a.id === "recovery")).toBe(true);
    expect(searchArticles("zzzzqqq")).toHaveLength(0);
    expect(searchArticles("").length).toBeGreaterThan(5);
  });
  it("ships three workspace templates", () => {
    expect(TEMPLATES.map((t) => t.key)).toEqual(["sprint", "bugs", "content"]);
    expect(getTemplate("bugs")?.tasks.length).toBeGreaterThan(0);
    expect(getTemplate("nope")).toBeUndefined();
  });
});
