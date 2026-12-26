import { listUnsubscribeHeaders, signUnsubscribeToken, unsubscribeUrl } from "@/lib/marketing/messages";
import { sendResendMessages } from "@/lib/marketing/delivery";
import { wrappedOrigin } from "@/lib/wrapped/origin";
import { renderWrappedEmailHtml, renderWrappedEmailText, wrappedEmailSubject } from "@/lib/wrapped/email";
import { signWrappedToken, wrappedPersonalPath } from "@/lib/wrapped/token";
import {
  loadAllOrdersForWrapped,
  loadMarketingStatuses,
  loadWrappedSends,
  loadWrappedStatsForEmail,
  recordWrappedSend,
  WrappedStorageError,
} from "@/lib/wrapped/store";
import {
  assertWrappedTestRecipient,
  clampSendLimit,
  nextSendBatch,
  planWrappedSend,
  type WrappedRecipient,
} from "@/lib/wrapped/send-plan";
import {
  RESEND_PER_SECOND,
  WRAPPED_FROM,
  WRAPPED_REPLY_TO,
  WRAPPED_YEAR,
} from "@/lib/wrapped/theme";
import type { WrappedStats } from "@/lib/wrapped/stats";

export type WrappedDryRun = {
  year: number;
  eligibleCount: number;
  skippedCount: number;
  alreadySentCount: number;
  remainingCount: number;
  eligible: WrappedRecipient[];
  skipped: { email: string; reason: string }[];
  missing: string[];
};

function missingSendConfig(): string[] {
  const missing: string[] = [];
  if (!process.env.WRAPPED_TOKEN_SECRET?.trim()) missing.push("WRAPPED_TOKEN_SECRET");
  if (!process.env.MARKETING_UNSUBSCRIBE_SECRET?.trim()) missing.push("MARKETING_UNSUBSCRIBE_SECRET");
  if (!process.env.RESEND_API_KEY?.trim()) missing.push("RESEND_API_KEY");
  return missing;
}

export async function dryRunWrappedSend(year = WRAPPED_YEAR): Promise<WrappedDryRun> {
  const [orders, subscriptions] = await Promise.all([
    loadAllOrdersForWrapped(),
    loadMarketingStatuses(),
  ]);
  let alreadySent: string[] = [];
  try {
    alreadySent = await loadWrappedSends(year);
  } catch (error) {
    if (!(error instanceof WrappedStorageError && error.missingMigration)) throw error;
  }
  const plan = planWrappedSend({ orders, subscriptions, alreadySent, year });
  const alreadySentCount = plan.skipped.filter((row) => row.reason === "already-sent").length;
  return {
    year,
    eligibleCount: plan.eligible.length + alreadySentCount,
    skippedCount: plan.skipped.length - alreadySentCount,
    alreadySentCount,
    remainingCount: plan.eligible.length,
    eligible: plan.eligible,
    skipped: plan.skipped,
    missing: missingSendConfig(),
  };
}

function personalLinks(email: string, year: number) {
  const token = signWrappedToken({ email, year });
  if (!token) throw new Error("WRAPPED_TOKEN_SECRET is not set.");
  const origin = wrappedOrigin();
  const path = wrappedPersonalPath(token, year);
  return {
    yearUrl: `${origin}${path}`,
    storyUrl: `${origin}/api/wrapped/card?kind=story&token=${encodeURIComponent(token)}`,
    postUrl: `${origin}/api/wrapped/card?kind=post&token=${encodeURIComponent(token)}`,
  };
}

function unsubscribeLink(email: string): string {
  const secret = process.env.MARKETING_UNSUBSCRIBE_SECRET?.trim() ?? "";
  const token = signUnsubscribeToken({ email }, secret);
  return unsubscribeUrl(wrappedOrigin(), token);
}

async function messageFor(email: string, stats: WrappedStats, year: number) {
  const links = personalLinks(email, year);
  const unsub = unsubscribeLink(email);
  return {
    idempotencyKey: `wrapped_${year}_${email}`.slice(0, 256),
    from: WRAPPED_FROM,
    to: email,
    replyTo: WRAPPED_REPLY_TO,
    subject: wrappedEmailSubject(stats),
    html: renderWrappedEmailHtml({
      stats,
      ...links,
      unsubscribeUrl: unsub,
      logoUrl: `${wrappedOrigin()}/yours-logo.png`,
    }),
    text: renderWrappedEmailText({ stats, yearUrl: links.yearUrl, unsubscribeUrl: unsub }),
    headers: listUnsubscribeHeaders(unsub),
    tags: [{ name: "kind", value: "wrapped" }, { name: "year", value: String(year) }],
  };
}

async function pauseForRateLimit() {
  await new Promise((resolve) => setTimeout(resolve, Math.ceil(1000 / RESEND_PER_SECOND)));
}

export async function sendWrappedTest(input: {
  to: unknown;
  sampleEmail?: unknown;
  year?: number;
}): Promise<{ sent: true; to: string; resendId: string } | { error: string }> {
  const to = assertWrappedTestRecipient(input.to);
  if (typeof to !== "string") return to;
  const missing = missingSendConfig();
  if (missing.length) return { error: `Set ${missing.join(", ")} before a test send.` };

  const year = input.year ?? WRAPPED_YEAR;
  const sample = typeof input.sampleEmail === "string" ? input.sampleEmail : to;
  const stats = await loadWrappedStatsForEmail(sample, year)
    ?? await loadWrappedStatsForEmail(to, year);
  if (!stats) return { error: "No 2026 rolls were found for that sample address." };

  const apiKey = process.env.RESEND_API_KEY!.trim();
  const message = await messageFor(to, stats, year);
  message.idempotencyKey = `wrapped_test_${year}_${to}_${Date.now()}`.slice(0, 256);
  const [outcome] = await sendResendMessages({ apiKey, messages: [message] });
  if (!outcome?.ok) return { error: outcome?.error ?? "The test email could not be sent." };
  return { sent: true, to, resendId: outcome.resendId };
}

export async function sendWrappedBatch(input: {
  limit?: unknown;
  year?: number;
}): Promise<{
  sent: { email: string; resendId: string }[];
  failed: { email: string; error: string }[];
  remaining: number;
  attempted: number;
}> {
  const missing = missingSendConfig();
  if (missing.length) {
    throw new Error(`Set ${missing.join(", ")} before sending.`);
  }
  const year = input.year ?? WRAPPED_YEAR;
  const limit = clampSendLimit(input.limit);
  const dry = await dryRunWrappedSend(year);
  const batch = nextSendBatch(dry.eligible, limit);
  const apiKey = process.env.RESEND_API_KEY!.trim();
  const sent: { email: string; resendId: string }[] = [];
  const failed: { email: string; error: string }[] = [];

  for (const recipient of batch) {
    const stats = await loadWrappedStatsForEmail(recipient.email, year);
    if (!stats) {
      failed.push({ email: recipient.email, error: "No 2026 rolls found." });
      continue;
    }
    const message = await messageFor(recipient.email, stats, year);
    const [outcome] = await sendResendMessages({ apiKey, messages: [message] });
    if (!outcome?.ok) {
      failed.push({ email: recipient.email, error: outcome?.error ?? "Send failed." });
      await pauseForRateLimit();
      continue;
    }
    try {
      await recordWrappedSend({ year, email: recipient.email, resendId: outcome.resendId });
      sent.push({ email: recipient.email, resendId: outcome.resendId });
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "Could not record the send.";
      failed.push({ email: recipient.email, error: messageText });
    }
    await pauseForRateLimit();
  }

  return {
    sent,
    failed,
    remaining: Math.max(0, dry.remainingCount - sent.length),
    attempted: batch.length,
  };
}
