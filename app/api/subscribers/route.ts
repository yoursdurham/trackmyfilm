import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { parseSubscriberDraft } from "@/lib/film-subscribers";
import { createFilmSubscriber, listFilmSubscribers } from "@/lib/film-subscribers-db";
import { readJson, subscriberError } from "@/app/api/subscribers/http";

export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  try {
    const subscribers = await listFilmSubscribers();
    return NextResponse.json(subscribers);
  } catch (err: unknown) {
    return subscriberError(err, "[GET /api/subscribers]");
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const body = await readJson(req);
  if (body instanceof NextResponse) return body;

  const parsed = parseSubscriberDraft(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const subscriber = await createFilmSubscriber(parsed.value);
    return NextResponse.json(subscriber, { status: 201 });
  } catch (err: unknown) {
    return subscriberError(err, "[POST /api/subscribers]");
  }
}
