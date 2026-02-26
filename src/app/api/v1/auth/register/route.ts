import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import { subscriptions, users } from "@/db/schema";
import { registerSchema } from "@/server/validation";
import { hashPassword, createSession, clientInfo } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/auth/rate-limiter";
import { createErrorResponse, ConflictError } from "@/server/errors/app-error";
import { generateId } from "@/lib/id";
import { eq } from "drizzle-orm";
import { clientIp, publicUser, readBody, setSessionCookie } from "@/server/api/helpers";
import { logEvent, notify, sendVerificationEmail } from "@/server/services/account";
import { addCard, changePlan } from "@/server/services/billing";

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`register:${clientIp(req)}`, 10, 60000);

    const validated = await readBody(req, registerSchema);

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, validated.email)).limit(1);
    if (existing.length > 0) {
      throw new ConflictError("An account with this email address already exists.");
    }

    const passwordHash = await hashPassword(validated.password);
    const userId = generateId("usr");

    const [newUser] = await db
      .insert(users)
      .values({
        id: userId,
        email: validated.email,
        name: validated.name,
        passwordHash,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    await db.insert(subscriptions).values({ userId, plan: "free" });

    // A paid plan chosen on the pricing page starts at once with a simulated test card. Nothing is charged.
    if (validated.plan && validated.plan !== "free") {
      await addCard(userId, { number: "4242424242424242", expMonth: 12, expYear: new Date().getFullYear() + 3, cvc: "123" });
      await changePlan(userId, validated.plan);
    }

    await logEvent(userId, "ACCOUNT_CREATED");
    await notify(userId, "account", "Welcome to Teamly", "Finish setting up your account in a few steps.", "/dashboard");
    // The verification email never blocks sign-up.
    await sendVerificationEmail({ id: userId, email: newUser.email }).catch((e) => console.error("[mail] verification failed", e));

    const { token, expiresAt } = await createSession(userId, clientInfo(req));

    const response = NextResponse.json(
      { data: { user: publicUser(newUser), token } },
      { status: 201 }
    );
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    return createErrorResponse(error);
  }
}
