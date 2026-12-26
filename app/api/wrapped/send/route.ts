import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { dryRunWrappedSend, sendWrappedBatch, sendWrappedTest } from "@/lib/wrapped/deliver";
import { WrappedStorageError } from "@/lib/wrapped/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const mode = body?.mode;
  try {
    if (mode === "dry-run") {
      return NextResponse.json(await dryRunWrappedSend());
    }
    if (mode === "test") {
      const result = await sendWrappedTest({
        to: body?.to,
        sampleEmail: body?.sampleEmail,
      });
      if ("error" in result) return NextResponse.json(result, { status: 400 });
      return NextResponse.json(result);
    }
    if (mode === "send") {
      return NextResponse.json(await sendWrappedBatch({ limit: body?.limit }));
    }
    return NextResponse.json({ error: "Choose dry-run, test, or send." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The Wrapped request failed.";
    const status = error instanceof WrappedStorageError && error.missingMigration ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
