import { notFound } from "next/navigation";
import WrappedEmpty from "@/components/wrapped/WrappedEmpty";
import WrappedStory from "@/components/wrapped/WrappedStory";
import { verifyWrappedToken } from "@/lib/wrapped/token";
import { loadWrappedStatsForEmail } from "@/lib/wrapped/store";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";

export const dynamic = "force-dynamic";

export default async function WrappedTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const payload = verifyWrappedToken(decodeURIComponent(token), undefined, WRAPPED_YEAR);
  if (!payload) notFound();

  const stats = await loadWrappedStatsForEmail(payload.email, WRAPPED_YEAR);
  if (!stats) {
    return (
      <WrappedEmpty
        title="This year is not ready"
        body="We could not find 2026 drop-offs for this link. If you think that is a mistake, write to hello@yoursdurham.com."
      />
    );
  }

  const encoded = encodeURIComponent(token);
  return (
    <WrappedStory
      stats={stats}
      storyHref={`/api/wrapped/card?kind=story&token=${encoded}`}
      postHref={`/api/wrapped/card?kind=post&token=${encoded}`}
    />
  );
}
