import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { subscriberError } from "@/app/api/subscribers/http";
import { getFilmSubscriber, recordSubscriberEmail } from "@/lib/film-subscribers-db";
import {
  deliverSubscriberCodesEmail,
  renderSubscriberCodesEmail,
} from "@/lib/subscriber-codes-email";
import {
  SUBSCRIBER_CODES_SUBJECT,
  SUBSCRIBER_CODES_TEMPLATE,
  subscriberFirstName,
} from "@/lib/subscriber-codes-email-label";
import { isValidEmail, normalizeEmail } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;
    const subscriber = await getFilmSubscriber(id);
    const message = renderSubscriberCodesEmail({
      firstName: subscriberFirstName(subscriber.name),
    });
    return NextResponse.json({
      subject: SUBSCRIBER_CODES_SUBJECT,
      to_email: subscriber.email,
      html: message.html,
      already_sent_at: subscriber.codes_email_sent_at ?? null,
    });
  } catch (err: unknown) {
    return subscriberError(err, "[GET /api/subscribers/codes-email]");
  }
}

export async function POST(_req: Request, { params }: RouteContext) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;
    const subscriber = await getFilmSubscriber(id);
    const to = normalizeEmail(subscriber.email);
    if (!isValidEmail(to)) {
      return NextResponse.json({ error: "That email address doesn’t look usable." }, { status: 400 });
    }

    const message = renderSubscriberCodesEmail({
      firstName: subscriberFirstName(subscriber.name),
    });
    const idempotencyKey = `subscriber-codes/${subscriber.id}/${crypto.randomUUID()}`;
    const delivery = await deliverSubscriberCodesEmail({
      to,
      html: message.html,
      text: message.text,
      idempotencyKey,
    });

    try {
      const logged = await recordSubscriberEmail({
        subscriberId: subscriber.id,
        template: SUBSCRIBER_CODES_TEMPLATE,
        toEmail: to,
        resendId: delivery.ok ? delivery.resendId : null,
        status: delivery.ok ? "sent" : "failed",
        error: delivery.ok ? null : delivery.error,
      });
      if (!delivery.ok) {
        console.error("[subscribers] codes email was not sent", delivery.error);
        return NextResponse.json(
          { error: "The codes email could not be sent. Nothing was delivered." },
          { status: 502 },
        );
      }
      return NextResponse.json({ sent_at: logged.sent_at });
    } catch (err: unknown) {
      if (!delivery.ok) throw err;
      const messageText = err instanceof Error ? err.message : "send log failed";
      console.error("[subscribers] codes email was sent but not logged", messageText);
      return NextResponse.json({
        sent_at: new Date().toISOString(),
        warning: "The email was sent, but the send log could not be saved. Check before sending it again.",
      });
    }
  } catch (err: unknown) {
    return subscriberError(err, "[POST /api/subscribers/codes-email]");
  }
}
