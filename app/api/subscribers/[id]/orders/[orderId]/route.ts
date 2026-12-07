import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { parseOrderDraft } from "@/lib/film-subscribers";
import { deleteSubscriberOrder, updateSubscriberOrder } from "@/lib/film-subscribers-db";
import { readJson, subscriberError } from "@/app/api/subscribers/http";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; orderId: string }> },
) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const body = await readJson(req);
  if (body instanceof NextResponse) return body;

  const parsed = parseOrderDraft(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const { id, orderId } = await params;
    const subscriber = await updateSubscriberOrder(id, orderId, parsed.value);
    return NextResponse.json(subscriber);
  } catch (err: unknown) {
    return subscriberError(err, "[PATCH /api/subscribers/orders]");
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; orderId: string }> },
) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  try {
    const { id, orderId } = await params;
    await deleteSubscriberOrder(id, orderId);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return subscriberError(err, "[DELETE /api/subscribers/orders]");
  }
}
