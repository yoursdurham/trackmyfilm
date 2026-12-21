import { isValidEmail, normalizeEmail } from "@/lib/validation";
import {
  DEFAULT_SEND_LIMIT,
  MAX_SEND_LIMIT,
  WRAPPED_YEAR,
} from "@/lib/wrapped/theme";
import { computeWrappedStats, firstNameFrom } from "@/lib/wrapped/stats";
import type { FilmOrder } from "@/lib/types";

export type SubscriptionStatus = "subscribed" | "unsubscribed" | "suppressed" | "none";

export type WrappedRecipient = {
  email: string;
  firstName: string;
  rolls: number;
  dropoffs: number;
  topStock: string;
  colorPercent: number;
  miles: number;
};

export type SkipReason =
  | "invalid-email"
  | "no-rolls"
  | "unsubscribed"
  | "suppressed"
  | "already-sent";

export type WrappedPlanRow = WrappedRecipient & {
  skip?: SkipReason;
};

export function clampSendLimit(raw: unknown): number {
  const parsed = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_SEND_LIMIT;
  return Math.min(MAX_SEND_LIMIT, Math.max(1, Math.floor(parsed)));
}

export function marketingSkipReason(status: string | null | undefined): SkipReason | null {
  if (status === "unsubscribed") return "unsubscribed";
  if (status === "suppressed") return "suppressed";
  return null;
}

export function groupOrdersByEmail(orders: FilmOrder[]): Map<string, FilmOrder[]> {
  const grouped = new Map<string, FilmOrder[]>();
  for (const order of orders) {
    const email = normalizeEmail(order.customer_email ?? "");
    if (!email) continue;
    const list = grouped.get(email) ?? [];
    list.push(order);
    grouped.set(email, list);
  }
  return grouped;
}

/**
 * Dry-run list. Anyone with 2026 rolls and a usable email is a candidate.
 * Unsubscribed and suppressed marketing rows are skipped. A live send also
 * skips addresses already in wrapped_sends.
 */
export function planWrappedSend(input: {
  orders: FilmOrder[];
  subscriptions: { email: string; status: string }[];
  alreadySent: Iterable<string>;
  year?: number;
}): {
  eligible: WrappedRecipient[];
  skipped: { email: string; reason: SkipReason }[];
  year: number;
} {
  const year = input.year ?? WRAPPED_YEAR;
  const statusByEmail = new Map<string, string>();
  for (const row of input.subscriptions) {
    const email = normalizeEmail(row.email);
    if (email) statusByEmail.set(email, row.status);
  }
  const sent = new Set([...input.alreadySent].map((email) => normalizeEmail(email)).filter(Boolean));

  const eligible: WrappedRecipient[] = [];
  const skipped: { email: string; reason: SkipReason }[] = [];

  for (const [email, orders] of groupOrdersByEmail(input.orders)) {
    if (!isValidEmail(email)) {
      skipped.push({ email, reason: "invalid-email" });
      continue;
    }
    const stats = computeWrappedStats(orders, {
      year,
      firstName: firstNameFrom(orders[0]?.customer_name),
    });
    if (!stats) {
      skipped.push({ email, reason: "no-rolls" });
      continue;
    }
    const marketing = marketingSkipReason(statusByEmail.get(email));
    if (marketing) {
      skipped.push({ email, reason: marketing });
      continue;
    }
    if (sent.has(email)) {
      skipped.push({ email, reason: "already-sent" });
      continue;
    }
    eligible.push({
      email,
      firstName: stats.firstName,
      rolls: stats.rolls,
      dropoffs: stats.dropoffs,
      topStock: stats.topStock,
      colorPercent: stats.colorPercent,
      miles: stats.miles,
    });
  }

  eligible.sort((left, right) => left.email.localeCompare(right.email));
  skipped.sort((left, right) => left.email.localeCompare(right.email));
  return { eligible, skipped, year };
}

export function nextSendBatch(eligible: WrappedRecipient[], limit: number): WrappedRecipient[] {
  return eligible.slice(0, clampSendLimit(limit));
}

/** Test sends may only go to the shop inbox. */
export function assertWrappedTestRecipient(to: unknown): string | { error: string } {
  if (typeof to !== "string") return { error: "Type one email address for the test." };
  const email = normalizeEmail(to);
  if (email !== "hello@yoursdurham.com") {
    return { error: "A Wrapped test can only go to hello@yoursdurham.com." };
  }
  return email;
}
