import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { parseSubscriberDraft } from "@/lib/film-subscribers";
import { updateFilmSubscriber } from "@/lib/film-subscribers-db";
import { readJson, subscriberError } from "@/app/api/subscribers/http";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const body = await readJson(req);
  if (body instanceof NextResponse) return body;

  const parsed = parseSubscriberDraft(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const { id } = await params;
    const subscriber = await updateFilmSubscriber(id, parsed.value);
    return NextResponse.json(subscriber);
  } catch (err: unknown) {
    return subscriberError(err, "[PATCH /api/subscribers]");
  }
}
