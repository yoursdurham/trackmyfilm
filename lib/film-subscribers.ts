/**
 * Film subscription plans and perk rules for Yours,.
 * Calendar months follow America/New_York. Perk dates are Postgres
 * date columns (YYYY-MM-DD) and are never parsed with `new Date`.
 */

import { parseDateOnly, todayDateOnly } from "@/lib/dropoff-date";
import { isValidEmail, normalizeEmail } from "@/lib/validation";

export const SUBSCRIPTION_PLANS = ["35mm", "120", "polaroid"] as const;
export type SubscriptionPlan = (typeof SUBSCRIPTION_PLANS)[number];

export const SUBSCRIBER_STATUSES = ["active", "paused", "canceled"] as const;
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];

export const PERK_CODES = ["SUBFREEPRINTS", "SUBDEV20", "SUBPRINTS40"] as const;
export type PerkCode = (typeof PERK_CODES)[number];

export const FREE_PRINTS_PERK: PerkCode = "SUBFREEPRINTS";

export const PLAN_LABELS: Record<SubscriptionPlan, string> = {
  "35mm": "35mm Film Subscription",
  "120": "120 Film Subscription",
  polaroid: "Polaroid",
};

export const STATUS_LABELS: Record<SubscriberStatus, string> = {
  active: "Active",
  paused: "Paused",
  canceled: "Canceled",
};

export const PERK_LABELS: Record<PerkCode, { title: string; detail: string }> = {
  SUBFREEPRINTS: {
    title: "Free prints",
    detail: "One free set of 4x6” prints with developing, once each month",
  },
  SUBDEV20: {
    title: "20% off developing",
    detail: "20% off developing",
  },
  SUBPRINTS40: {
    title: "40% off printing",
    detail: "40% off printing",
  },
};

const PLAN_SET = new Set<string>(SUBSCRIPTION_PLANS);
const STATUS_SET = new Set<string>(SUBSCRIBER_STATUSES);
const PERK_SET = new Set<string>(PERK_CODES);
const STATUS_RANK: Record<SubscriberStatus, number> = {
  active: 0,
  paused: 1,
  canceled: 2,
};

export type SubscriberPerkUse = {
  id: string;
  subscriber_id: string;
  perk_code: PerkCode;
  used_on: string;
  film_order_id: string | null;
  order_number: string | null;
  notes: string | null;
  created_at?: string;
};

export type FilmSubscriber = {
  id: string;
  customer_id: string | null;
  name: string;
  email: string;
  plan: SubscriptionPlan;
  status: SubscriberStatus;
  start_date: string;
  squarespace_order_number: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  perk_uses: SubscriberPerkUse[];
};

export type SubscriberDraft = {
  name: string;
  email: string;
  plan: SubscriptionPlan;
  status: SubscriberStatus;
  start_date: string;
  squarespace_order_number: string | null;
  notes: string | null;
};

export type PerkDraft = {
  perk_code: PerkCode;
  used_on: string;
  order_number: string | null;
  notes: string | null;
};

export type ActivePlanCounts = Record<SubscriptionPlan, number>;

type ParseOk<T> = { ok: true; value: T };
type ParseErr = { ok: false; error: string };

export function isSubscriptionPlan(value: unknown): value is SubscriptionPlan {
  return typeof value === "string" && PLAN_SET.has(value);
}

export function isSubscriberStatus(value: unknown): value is SubscriberStatus {
  return typeof value === "string" && STATUS_SET.has(value);
}

export function isPerkCode(value: unknown): value is PerkCode {
  return typeof value === "string" && PERK_SET.has(value);
}

/** YYYY-MM for a stored calendar day, or null when it is not one. */
export function monthKeyFromDateOnly(value: string | null | undefined): string | null {
  const day = parseDateOnly(value);
  if (!day) return null;
  return day.slice(0, 7);
}

/** YYYY-MM for the current calendar month in America/New_York. */
export function shopMonthKey(now: Date = new Date()): string {
  return todayDateOnly(now).slice(0, 7);
}

export function sortSubscribers<T extends { status: SubscriberStatus; name: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (byStatus !== 0) return byStatus;
    return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  });
}

export function activePlanCounts(
  subscribers: Array<{ plan: SubscriptionPlan; status: SubscriberStatus }>,
): ActivePlanCounts {
  const counts: ActivePlanCounts = { "35mm": 0, "120": 0, polaroid: 0 };
  for (const subscriber of subscribers) {
    if (subscriber.status !== "active") continue;
    counts[subscriber.plan] += 1;
  }
  return counts;
}

export function describeActiveSubscribers(counts: ActivePlanCounts): string {
  const total = counts["35mm"] + counts["120"] + counts.polaroid;
  if (total === 0) return "Yours, has no active film subscribers right now.";
  const people = total === 1 ? "1 active film subscriber" : `${total} active film subscribers`;
  return `Yours, has ${people}: ${planCountPhrase(counts["35mm"], "35mm film")}, ${planCountPhrase(counts["120"], "120 film")}, and ${planCountPhrase(counts.polaroid, "Polaroid")}.`;
}

function planCountPhrase(count: number, label: string): string {
  if (count === 0) return `none on ${label}`;
  if (count === 1) return `1 on ${label}`;
  return `${count} on ${label}`;
}

export type FreePrintsMonth = {
  month: string;
  available: boolean;
  use: SubscriberPerkUse | null;
};

/**
 * SUBFREEPRINTS for the current America/New_York calendar month.
 * A use counts when its stored calendar day falls in that month.
 */
export function freePrintsThisMonth(
  uses: SubscriberPerkUse[],
  now: Date = new Date(),
): FreePrintsMonth {
  const month = shopMonthKey(now);
  const matches = uses
    .filter((use) => use.perk_code === FREE_PRINTS_PERK && monthKeyFromDateOnly(use.used_on) === month)
    .sort(comparePerkUsesNewestFirst);
  return {
    month,
    available: matches.length === 0,
    use: matches[0] ?? null,
  };
}

/** True when SUBFREEPRINTS is already logged in the calendar month of `usedOn`. */
export function freePrintMonthTaken(uses: SubscriberPerkUse[], usedOn: string): boolean {
  const month = monthKeyFromDateOnly(usedOn);
  if (!month) return false;
  return uses.some(
    (use) => use.perk_code === FREE_PRINTS_PERK && monthKeyFromDateOnly(use.used_on) === month,
  );
}

export function perkHistory(uses: SubscriberPerkUse[], code: PerkCode): SubscriberPerkUse[] {
  return uses.filter((use) => use.perk_code === code).sort(comparePerkUsesNewestFirst);
}

export function timesUsedLabel(count: number): string {
  if (count === 0) return "Not used yet";
  if (count === 1) return "Used once";
  return `Used ${count} times`;
}

function comparePerkUsesNewestFirst(a: SubscriberPerkUse, b: SubscriberPerkUse): number {
  if (a.used_on !== b.used_on) return a.used_on < b.used_on ? 1 : -1;
  const aCreated = a.created_at ?? "";
  const bCreated = b.created_at ?? "";
  if (aCreated !== bCreated) return aCreated < bCreated ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

export function parseSubscriberDraft(body: unknown): ParseOk<SubscriberDraft> | ParseErr {
  if (!isRecord(body)) return { ok: false, error: "The form could not be read." };

  const name = requiredText(body.name, 200, "Add a name.");
  if (!name.ok) return name;

  if (typeof body.email !== "string" || !isValidEmail(body.email)) {
    return { ok: false, error: "That email doesn’t look right." };
  }
  const email = normalizeEmail(body.email);
  if (email.length > 320) return { ok: false, error: "That email is too long." };

  if (!isSubscriptionPlan(body.plan)) {
    return { ok: false, error: "Pick a plan: 35mm, 120, or Polaroid." };
  }

  const status = body.status === undefined || body.status === ""
    ? "active"
    : body.status;
  if (!isSubscriberStatus(status)) {
    return { ok: false, error: "Pick a status: active, paused, or canceled." };
  }

  const startDate = requiredDate(body.start_date, "Pick the day the subscription started.");
  if (!startDate.ok) return startDate;

  const orderNumber = optionalText(body.squarespace_order_number, 80, "The Squarespace order number");
  if (!orderNumber.ok) return orderNumber;

  const notes = optionalText(body.notes, 4000, "Notes");
  if (!notes.ok) return notes;

  return {
    ok: true,
    value: {
      name: name.value,
      email,
      plan: body.plan,
      status,
      start_date: startDate.value,
      squarespace_order_number: orderNumber.value,
      notes: notes.value,
    },
  };
}

export function parsePerkDraft(body: unknown): ParseOk<PerkDraft> | ParseErr {
  if (!isRecord(body)) return { ok: false, error: "The form could not be read." };

  if (!isPerkCode(body.perk_code)) {
    return { ok: false, error: "Pick a perk to log." };
  }

  const usedOn = requiredDate(body.used_on, "Pick the day the perk was used.");
  if (!usedOn.ok) return usedOn;

  const orderNumber = optionalText(body.order_number, 80, "The order number");
  if (!orderNumber.ok) return orderNumber;

  const notes = optionalText(body.notes, 4000, "Notes");
  if (!notes.ok) return notes;

  return {
    ok: true,
    value: {
      perk_code: body.perk_code,
      used_on: usedOn.value,
      order_number: orderNumber.value,
      notes: notes.value,
    },
  };
}

function requiredDate(value: unknown, emptyMessage: string): ParseOk<string> | ParseErr {
  if (typeof value !== "string" || !value.trim()) return { ok: false, error: emptyMessage };
  const day = parseDateOnly(value);
  if (!day) return { ok: false, error: "That date doesn’t look like a real calendar day." };
  return { ok: true, value: day };
}

function requiredText(value: unknown, max: number, emptyMessage: string): ParseOk<string> | ParseErr {
  if (typeof value !== "string") return { ok: false, error: emptyMessage };
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return { ok: false, error: emptyMessage };
  if (trimmed.length > max) return { ok: false, error: "That name is too long." };
  return { ok: true, value: trimmed };
}

function optionalText(value: unknown, max: number, label: string): ParseOk<string | null> | ParseErr {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: `${label} needs to be text.` };
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > max) return { ok: false, error: `${label} is too long.` };
  return { ok: true, value: trimmed };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
