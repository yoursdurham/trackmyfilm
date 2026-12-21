import { NextResponse } from "next/server";
import { resolveWrappedEmail } from "@/lib/wrapped/access";
import { wrappedCardResponse, type WrappedCardKind } from "@/lib/wrapped/og-card";
import { loadWrappedStatsForEmail } from "@/lib/wrapped/store";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") === "post" ? "post" : "story";
  const resolved = await resolveWrappedEmail({
    token: url.searchParams.get("token"),
    staffEmail: url.searchParams.get("email"),
    year: WRAPPED_YEAR,
  });
  if (!resolved) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const stats = await loadWrappedStatsForEmail(resolved.email, WRAPPED_YEAR);
  if (!stats) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const image = await wrappedCardResponse(stats, kind as WrappedCardKind);
  const filename = kind === "post" ? "yours-2026-post.png" : "yours-2026-story.png";
  image.headers.set("Content-Disposition", `attachment; filename="${filename}"`);
  image.headers.set("Cache-Control", "private, no-store");
  return image;
}
