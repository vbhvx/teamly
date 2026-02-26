import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { devEmails } from "@/db/schema";

/** Development mail outbox. Returns 404 in production. Nothing is ever sent. */
export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found" } }, { status: 404 });
  const to = req.nextUrl.searchParams.get("to");
  const rows = await db.select().from(devEmails).where(to ? eq(devEmails.toEmail, to.toLowerCase()) : undefined).orderBy(desc(devEmails.createdAt)).limit(50);
  return NextResponse.json({ data: rows });
}
