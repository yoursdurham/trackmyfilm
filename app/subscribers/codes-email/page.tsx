import type { Metadata } from "next";
import Link from "next/link";
import InternalHeader from "@/components/InternalHeader";
import { getFilmSubscriber } from "@/lib/film-subscribers-db";
import { renderSubscriberCodesEmail } from "@/lib/subscriber-codes-email";
import {
  SUBSCRIBER_CODES_SUBJECT,
  codesEmailPreviewName,
  subscriberFirstName,
} from "@/lib/subscriber-codes-email-label";
import { isSubscribersPreview } from "@/lib/subscribers-preview";

export const metadata: Metadata = {
  title: "Subscriber codes email",
};

export const dynamic = "force-dynamic";

export default async function SubscriberCodesEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; name?: string; id?: string }>;
}) {
  const params = await searchParams;
  const preview = isSubscribersPreview("/subscribers/codes-email", params.preview ?? null);
  let firstName = codesEmailPreviewName(params.name);
  let note = `This is a sample greeting for ${firstName}. Nothing is sent from this page.`;

  if (!preview && params.id) {
    try {
      const subscriber = await getFilmSubscriber(params.id);
      firstName = subscriberFirstName(subscriber.name);
      note = `This is the greeting for ${subscriber.name}. Nothing is sent from this page.`;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "preview failed";
      console.error("[subscribers] codes email preview", message);
      firstName = "Alex";
      note = "That subscriber could not be loaded, so this is a sample greeting. Nothing is sent from this page.";
    }
  }

  const message = renderSubscriberCodesEmail({ firstName });
  const back = preview ? "/subscribers?preview=1" : "/subscribers";

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-50 via-orange-50/30 to-amber-50/20">
      <InternalHeader title="Subscriber codes email" subtitle="Preview" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6 sm:px-6">
        <p className="text-sm leading-relaxed text-slate-600">{note}</p>
        <p className="text-sm text-slate-700">
          <span className="text-slate-500">Subject </span>
          <span className="font-medium text-slate-800">{SUBSCRIBER_CODES_SUBJECT}</span>
        </p>
        <iframe
          title="Subscriber codes email"
          sandbox=""
          srcDoc={message.html}
          className="h-[1100px] w-full rounded-xl border border-stone-200 bg-[#F3EFE6]"
        />
        <p className="text-sm">
          <Link
            href={back}
            className="font-medium text-amber-800 underline decoration-amber-300 underline-offset-2"
          >
            Back to subscribers
          </Link>
        </p>
      </main>
    </div>
  );
}
