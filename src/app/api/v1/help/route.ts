import { NextRequest } from "next/server";
import { ok } from "@/server/api/helpers";
import { searchArticles } from "@/server/help-articles";

/** Public: searchable help articles. */
export async function GET(req: NextRequest) {
  return ok(searchArticles(req.nextUrl.searchParams.get("q") ?? ""));
}
