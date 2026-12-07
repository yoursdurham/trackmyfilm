import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { parseShipmentDraft } from "@/lib/film-subscribers";
import { deleteSubscriberShipment, updateSubscriberShipment } from "@/lib/film-subscribers-db";
import { readJson, subscriberError } from "@/app/api/subscribers/http";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; shipmentId: string }> },
) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const body = await readJson(req);
  if (body instanceof NextResponse) return body;

  const parsed = parseShipmentDraft(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const { id, shipmentId } = await params;
    const subscriber = await updateSubscriberShipment(id, shipmentId, parsed.value);
    return NextResponse.json(subscriber);
  } catch (err: unknown) {
    return subscriberError(err, "[PATCH /api/subscribers/shipments]");
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; shipmentId: string }> },
) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  try {
    const { id, shipmentId } = await params;
    await deleteSubscriberShipment(id, shipmentId);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return subscriberError(err, "[DELETE /api/subscribers/shipments]");
  }
}
