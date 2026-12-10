import type { Metadata } from "next";
import SubscribersScreen from "@/components/subscribers/SubscribersScreen";
import { previewCodesEmailHtml, previewFilmSubscribers } from "@/lib/subscribers-preview-data";
import { isSubscribersPreview } from "@/lib/subscribers-preview";

export const metadata: Metadata = {
  title: "Subscribers",
};

export const dynamic = "force-dynamic";

export default async function SubscribersPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const params = await searchParams;
  if (isSubscribersPreview("/subscribers", params.preview ?? null)) {
    const initialSubscribers = previewFilmSubscribers();
    return (
      <SubscribersScreen
        initialSubscribers={initialSubscribers}
        codesEmailHtml={previewCodesEmailHtml(initialSubscribers)}
        layoutPreview
      />
    );
  }
  return <SubscribersScreen />;
}
