import type { FilmSubscriber } from "@/lib/film-subscribers";
import { renderSubscriberCodesEmail } from "@/lib/subscriber-codes-email";
import { subscriberFirstName } from "@/lib/subscriber-codes-email-label";

/** Sample rows for the dev-only subscribers layout. Not real people. */
export function previewFilmSubscribers(): FilmSubscriber[] {
  return [
    {
      id: "11111111-1111-4111-8111-111111111111",
      customer_id: null,
      name: "Alex Rivera",
      email: "alex.sample@example.com",
      plan: "35mm",
      frequency: "monthly",
      status: "active",
      start_date: "2026-01-15",
      squarespace_order_number: null,
      notes: null,
      perk_uses: [],
      orders: [],
      shipments: [],
      codes_email_sent_at: null,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      customer_id: null,
      name: "Jordan Lee",
      email: "jordan.sample@example.com",
      plan: "120",
      frequency: "quarterly",
      status: "active",
      start_date: "2025-11-02",
      squarespace_order_number: null,
      notes: null,
      perk_uses: [],
      orders: [],
      shipments: [],
      codes_email_sent_at: "2026-12-10T16:30:00.000Z",
    },
  ];
}

export function previewCodesEmailHtml(subscribers: FilmSubscriber[]): Record<string, string> {
  const html: Record<string, string> = {};
  for (const subscriber of subscribers) {
    html[subscriber.id] = renderSubscriberCodesEmail({
      firstName: subscriberFirstName(subscriber.name),
    }).html;
  }
  return html;
}
