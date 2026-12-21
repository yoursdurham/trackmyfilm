import WrappedEmpty from "@/components/wrapped/WrappedEmpty";
import WrappedStory from "@/components/wrapped/WrappedStory";
import { sessionEmail } from "@/lib/wrapped/access";
import { loadWrappedStatsForEmail } from "@/lib/wrapped/store";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";

export const dynamic = "force-dynamic";

export default async function WrappedYearPage() {
  const email = await sessionEmail();
  if (!email) {
    return (
      <WrappedEmpty
        title="Sign in to see your year"
        body="Your 2026 recap lives on your account. If you got an email from us, the button in that note opens your year without signing in."
        actionHref="/account/login"
        actionLabel="Go to your account"
      />
    );
  }

  const stats = await loadWrappedStatsForEmail(email, WRAPPED_YEAR);
  if (!stats) {
    return (
      <WrappedEmpty
        title="No 2026 rolls yet"
        body="When you drop film off with us this year, your recap will show up here."
        actionHref="/account"
        actionLabel="Back to your account"
      />
    );
  }

  return (
    <WrappedStory
      stats={stats}
      storyHref="/api/wrapped/card?kind=story"
      postHref="/api/wrapped/card?kind=post"
    />
  );
}
