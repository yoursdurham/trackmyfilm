import { NextResponse } from "next/server";
import { SubscriberStorageError } from "@/lib/film-subscribers-db";

export function subscriberError(err: unknown, label: string) {
  if (err instanceof SubscriberStorageError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "Unknown error";
  console.error(label, message);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function readJson(req: Request): Promise<unknown | NextResponse> {
  try {
    return await req.json();
  } catch {
    return NextResponse.json({ error: "The form could not be read." }, { status: 400 });
  }
}
