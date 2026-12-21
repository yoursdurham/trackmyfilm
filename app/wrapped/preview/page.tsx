import { redirect } from "next/navigation";
import WrappedEmpty from "@/components/wrapped/WrappedEmpty";
import WrappedStory from "@/components/wrapped/WrappedStory";
import { staffSession } from "@/lib/wrapped/access";
import { loadWrappedStatsForEmail } from "@/lib/wrapped/store";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";
import { isValidEmail, normalizeEmail } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function WrappedPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  if (!(await staffSession())) redirect("/login?redirectTo=/wrapped/preview");
  const email = normalizeEmail((await searchParams).email ?? "");
  if (!email || !isValidEmail(email)) {
    return (
      <WrappedEmpty
        title="Preview a customer's year"
        body="Open this page from the Wrapped send tool with one customer email. This preview is staff-only."
        actionHref="/wrapped/send"
        actionLabel="Back to the send tool"
      />
    );
  }
  const stats = await loadWrappedStatsForEmail(email, WRAPPED_YEAR);
  if (!stats) {
    return (
      <WrappedEmpty
        title="No 2026 rolls for that address"
        body="That customer does not have counted rolls in 2026."
        actionHref="/wrapped/send"
        actionLabel="Back to the send tool"
      />
    );
  }
  const encoded = encodeURIComponent(email);
  return (
    <WrappedStory
      stats={stats}
      storyHref={`/api/wrapped/card?kind=story&email=${encoded}`}
      postHref={`/api/wrapped/card?kind=post&email=${encoded}`}
    />
  );
}
