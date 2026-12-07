import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { deleteSubscriberPerk } from "@/lib/film-subscribers-db";
import { subscriberError } from "@/app/api/subscribers/http";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; perkId: string }> },
) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  try {
    const { id, perkId } = await params;
    await deleteSubscriberPerk(id, perkId);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return subscriberError(err, "[DELETE /api/subscribers/perks]");
  }
}
