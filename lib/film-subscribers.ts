/**
 * Film subscription plans and perk rules for Yours,.
 * Calendar months follow America/New_York. Perk dates are Postgres
 * date columns (YYYY-MM-DD) and are never parsed with `new Date`.
 */

import { formatDateOnly, parseDateOnly, todayDateOnly } from "@/lib/dropoff-date";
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

export const BILLING_FREQUENCIES = ["monthly", "quarterly"] as const;
export type BillingFrequency = (typeof BILLING_FREQUENCIES)[number];

export const FREQUENCY_LABELS: Record<BillingFrequency, string> = {
  monthly: "Monthly",
  quarterly: "Every 3 months",
};

const FREQUENCY_MONTHS: Record<BillingFrequency, number> = {
  monthly: 1,
  quarterly: 3,
};

export const PERK_LABELS: Record<PerkCode, { title: string; detail: string; checkoutCode: string }> = {
  SUBFREEPRINTS: {
    title: "Free prints",
    detail: "One free set of 4x6” prints with developing, once each month",
    checkoutCode: "SUBFREEPRINTS",
  },
  SUBDEV20: {
    title: "20% off developing",
    detail: "20% off developing",
    checkoutCode: "SUBDEV20",
  },
  // Logged as SUBPRINTS40 so existing rows and the database check stay valid.
  // Customers enter SUB40PRINTS at the print site.
  SUBPRINTS40: {
    title: "40% off prints",
    detail: "40% off prints with code SUB40PRINTS at prints.yoursdurham.com",
    checkoutCode: "SUB40PRINTS",
  },
};

const PLAN_SET = new Set<string>(SUBSCRIPTION_PLANS);
const STATUS_SET = new Set<string>(SUBSCRIBER_STATUSES);
const PERK_SET = new Set<string>(PERK_CODES);
const FREQUENCY_SET = new Set<string>(BILLING_FREQUENCIES);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

export type SubscriberShipmentItem = {
  id: string;
  shipment_id: string;
  film_name: string;
  format: string | null;
  quantity: number;
};

export type SubscriberShipment = {
  id: string;
  subscriber_id: string;
  order_id: string | null;
  shipped_on: string;
  tracking_number: string | null;
  notes: string | null;
  created_at?: string;
  items: SubscriberShipmentItem[];
};

export type SubscriberOrder = {
  id: string;
  subscriber_id: string;
  placed_on: string;
  amount: string | null;
  reference: string | null;
  notes: string | null;
  created_at?: string;
};

export type FilmSubscriber = {
  id: string;
  customer_id: string | null;
  name: string;
  email: string;
  plan: SubscriptionPlan;
  frequency: BillingFrequency;
  status: SubscriberStatus;
  start_date: string;
  squarespace_order_number: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  perk_uses: SubscriberPerkUse[];
  orders: SubscriberOrder[];
  shipments: SubscriberShipment[];
  /** Latest successful codes email. Missing when that log has not been read. */
  codes_email_sent_at?: string | null;
};

export type SubscriberDraft = {
  name: string;
  email: string;
  plan: SubscriptionPlan;
  frequency: BillingFrequency;
  status: SubscriberStatus;
  start_date: string;
  squarespace_order_number: string | null;
  notes: string | null;
};

export type OrderDraft = {
  placed_on: string;
  amount: string | null;
  reference: string | null;
  notes: string | null;
};

export type ShipmentItemDraft = {
  film_name: string;
  format: string | null;
  quantity: number;
};

export type ShipmentDraft = {
  shipped_on: string;
  tracking_number: string | null;
  notes: string | null;
  order_id: string | null;
  items: ShipmentItemDraft[];
};

export type PerkDraft = {
  perk_code: PerkCode;
  used_on: string;
  order_number: string | null;
  notes: string | null;
};

export type ActivePlanCounts = Record<SubscriptionPlan, number>;
export type ActiveFrequencyCounts = Record<BillingFrequency, number>;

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

export function isBillingFrequency(value: unknown): value is BillingFrequency {
  return typeof value === "string" && FREQUENCY_SET.has(value);
}

export function frequencyLabel(frequency: BillingFrequency): string {
  return FREQUENCY_LABELS[frequency];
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

export function activeFrequencyCounts(
  subscribers: Array<{ frequency: BillingFrequency; status: SubscriberStatus }>,
): ActiveFrequencyCounts {
  const counts: ActiveFrequencyCounts = { monthly: 0, quarterly: 0 };
  for (const subscriber of subscribers) {
    if (subscriber.status !== "active") continue;
    counts[subscriber.frequency] += 1;
  }
  return counts;
}

export function describeActiveSubscribers(
  counts: ActivePlanCounts,
  frequencyCounts: ActiveFrequencyCounts,
): string {
  const total = counts["35mm"] + counts["120"] + counts.polaroid;
  if (total === 0) return "Yours, has no active film subscribers right now.";
  const people = total === 1 ? "1 active film subscriber" : `${total} active film subscribers`;
  const plans = `Yours, has ${people}: ${planCountPhrase(counts["35mm"], "35mm film")}, ${planCountPhrase(counts["120"], "120 film")}, and ${planCountPhrase(counts.polaroid, "Polaroid")}.`;
  return `${plans} ${payPhrase(frequencyCounts.monthly, "monthly")}, and ${payPhrase(frequencyCounts.quarterly, "every 3 months")}.`;
}

function planCountPhrase(count: number, label: string): string {
  if (count === 0) return `none on ${label}`;
  if (count === 1) return `1 on ${label}`;
  return `${count} on ${label}`;
}

function payPhrase(count: number, label: string): string {
  if (count === 0) return `none pay ${label}`;
  if (count === 1) return `1 pays ${label}`;
  return `${count} pay ${label}`;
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

  const frequency = body.frequency === undefined || body.frequency === ""
    ? "monthly"
    : body.frequency;
  if (!isBillingFrequency(frequency)) {
    return { ok: false, error: "Pick how often they are billed: monthly or every 3 months." };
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
      frequency,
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

/**
 * Add calendar months to a YYYY-MM-DD day.
 * Month length is clamped (Jan 31 plus one month is Feb 28, or Feb 29 in a leap year).
 * The stored day is never parsed with `new Date("YYYY-MM-DD")`.
 */
export function addCalendarMonths(value: string, months: number): string | null {
  const day = parseDateOnly(value);
  if (!day || !Number.isInteger(months)) return null;
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const date = Number(day.slice(8, 10));
  const monthIndex = month - 1 + months;
  const nextYear = year + Math.floor(monthIndex / 12);
  const nextMonthIndex = ((monthIndex % 12) + 12) % 12;
  const nextMonth = nextMonthIndex + 1;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const nextDate = Math.min(date, lastDay);
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-${String(nextDate).padStart(2, "0")}`;
}

export function nextOrderExpected(
  orders: Array<{ placed_on: string }>,
  frequency: BillingFrequency,
): string | null {
  let latest: string | null = null;
  for (const order of orders) {
    const day = parseDateOnly(order.placed_on);
    if (!day) continue;
    if (!latest || day > latest) latest = day;
  }
  if (!latest) return null;
  return addCalendarMonths(latest, FREQUENCY_MONTHS[frequency]);
}

export function nextOrderExpectedLabel(
  orders: Array<{ placed_on: string }>,
  frequency: BillingFrequency,
): string {
  const day = nextOrderExpected(orders, frequency);
  const formatted = day ? formatDateOnly(day) : null;
  if (!formatted) return "Log an order to see when the next one is expected.";
  return `Next order expected ${formatted}`;
}

export function formatSubscriberAmount(amount: string | null | undefined): string | null {
  if (!amount) return null;
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export function describeOrderPlacement(order: {
  placed_on: string;
  amount: string | null;
  reference: string | null;
}): string {
  const placed = formatDateOnly(order.placed_on);
  const parts = [placed ? `Placed ${placed}` : "Placed"];
  const money = formatSubscriberAmount(order.amount);
  if (money) parts.push(money);
  const reference = order.reference?.trim();
  if (reference) parts.push(reference);
  return parts.join(" · ");
}

export function describeShipmentFilms(
  items: Array<{ film_name: string; quantity: number; format?: string | null }>,
): string {
  return items.map((item) => {
    const format = item.format?.trim();
    const name = item.film_name.trim();
    const label = format ? `${name} (${format})` : name;
    return `${label} x${item.quantity}`;
  }).join(", ");
}

export function totalRolls(items: Array<{ quantity: number }>): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function rollsLabel(count: number): string {
  return count === 1 ? "1 roll" : `${count} rolls`;
}

export function describeShipment(shipment: {
  shipped_on: string;
  tracking_number: string | null;
  items: Array<{ film_name: string; quantity: number; format?: string | null }>;
}): string {
  const date = formatDateOnly(shipment.shipped_on) ?? shipment.shipped_on;
  const films = describeShipmentFilms(shipment.items);
  const rolls = rollsLabel(totalRolls(shipment.items));
  const tracking = shipment.tracking_number?.trim();
  return [date, films, rolls, tracking ? `tracking ${tracking}` : null].filter(Boolean).join(" · ");
}

export type FilmTallyLine = { film_name: string; rolls: number };

export function filmsSentTally(
  shipments: Array<{ items: Array<{ film_name: string; quantity: number }> }>,
): FilmTallyLine[] {
  const totals = new Map<string, FilmTallyLine>();
  for (const shipment of shipments) {
    for (const item of shipment.items) {
      const filmName = item.film_name.trim().replace(/\s+/g, " ");
      if (!filmName || !Number.isInteger(item.quantity) || item.quantity <= 0) continue;
      const key = filmName.toLowerCase();
      const existing = totals.get(key);
      if (existing) existing.rolls += item.quantity;
      else totals.set(key, { film_name: filmName, rolls: item.quantity });
    }
  }
  return [...totals.values()].sort((a, b) => {
    if (a.rolls !== b.rolls) return b.rolls - a.rolls;
    return a.film_name.localeCompare(b.film_name, "en", { sensitivity: "base" });
  });
}

export function sortOrdersNewestFirst<T extends { placed_on: string; created_at?: string; id: string }>(
  orders: T[],
): T[] {
  return [...orders].sort((a, b) => compareNewest(a.placed_on, b.placed_on, a.created_at, b.created_at, a.id, b.id));
}

export function sortShipmentsNewestFirst<T extends { shipped_on: string; created_at?: string; id: string }>(
  shipments: T[],
): T[] {
  return [...shipments].sort((a, b) => compareNewest(a.shipped_on, b.shipped_on, a.created_at, b.created_at, a.id, b.id));
}

export function sortShipmentItems<T extends { film_name: string; id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const byName = a.film_name.localeCompare(b.film_name, "en", { sensitivity: "base" });
    if (byName !== 0) return byName;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function shipmentsForOrder<T extends { order_id: string | null; shipped_on: string; created_at?: string; id: string }>(
  shipments: T[],
  orderId: string,
): T[] {
  return sortShipmentsNewestFirst(shipments.filter((shipment) => shipment.order_id === orderId));
}

export function shipmentsWithoutListedOrder<T extends { order_id: string | null; shipped_on: string; created_at?: string; id: string }>(
  shipments: T[],
  orderIds: ReadonlySet<string>,
): T[] {
  return sortShipmentsNewestFirst(
    shipments.filter((shipment) => !shipment.order_id || !orderIds.has(shipment.order_id)),
  );
}

function compareNewest(
  aDate: string,
  bDate: string,
  aCreated: string | undefined,
  bCreated: string | undefined,
  aId: string,
  bId: string,
): number {
  if (aDate !== bDate) return aDate < bDate ? 1 : -1;
  const aStamp = aCreated ?? "";
  const bStamp = bCreated ?? "";
  if (aStamp !== bStamp) return aStamp < bStamp ? 1 : -1;
  return aId < bId ? 1 : aId > bId ? -1 : 0;
}

export function parseMoney(value: unknown): ParseOk<string | null> | ParseErr {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, error: "That amount doesn’t look right." };
    return parseMoney(value.toFixed(2));
  }
  if (typeof value !== "string") return { ok: false, error: "That amount doesn’t look right." };
  const trimmed = value.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.startsWith("-")) return { ok: false, error: "The amount can’t be negative." };
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return { ok: false, error: "Use a dollar amount with up to two decimal places." };
  }
  const [whole, fraction = ""] = trimmed.split(".");
  if (fraction.length > 2 || whole.length > 8) {
    return { ok: false, error: fraction.length > 2
      ? "Use a dollar amount with up to two decimal places."
      : "That amount is too large." };
  }
  return { ok: true, value: `${Number(whole)}.${fraction.padEnd(2, "0")}` };
}

export function parseQuantity(value: unknown): ParseOk<number> | ParseErr {
  const raw = typeof value === "number" ? String(value) : value;
  if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) {
    return { ok: false, error: "Quantity needs to be a whole number from 1 to 99." };
  }
  const quantity = Number(raw.trim());
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return { ok: false, error: "Quantity needs to be a whole number from 1 to 99." };
  }
  return { ok: true, value: quantity };
}

export function parseOrderDraft(body: unknown): ParseOk<OrderDraft> | ParseErr {
  if (!isRecord(body)) return { ok: false, error: "The form could not be read." };

  const placedOn = requiredDate(body.placed_on, "Pick the day the order was placed.");
  if (!placedOn.ok) return placedOn;

  const amount = parseMoney(body.amount);
  if (!amount.ok) return amount;

  const reference = optionalText(body.reference, 120, "The reference");
  if (!reference.ok) return reference;

  const notes = optionalText(body.notes, 4000, "Notes");
  if (!notes.ok) return notes;

  return {
    ok: true,
    value: {
      placed_on: placedOn.value,
      amount: amount.value,
      reference: reference.value,
      notes: notes.value,
    },
  };
}

export function parseShipmentDraft(body: unknown): ParseOk<ShipmentDraft> | ParseErr {
  if (!isRecord(body)) return { ok: false, error: "The form could not be read." };

  const shippedOn = requiredDate(body.shipped_on, "Pick the day the film went out.");
  if (!shippedOn.ok) return shippedOn;

  const tracking = optionalText(body.tracking_number, 80, "The tracking number");
  if (!tracking.ok) return tracking;

  const notes = optionalText(body.notes, 4000, "Notes");
  if (!notes.ok) return notes;

  const orderId = optionalOrderId(body.order_id);
  if (!orderId.ok) return orderId;

  if (!Array.isArray(body.items)) return { ok: false, error: "Add at least one film." };

  const items: ShipmentItemDraft[] = [];
  for (const line of body.items) {
    const parsed = parseShipmentItem(line);
    if (!parsed.ok) return parsed;
    if (parsed.value) items.push(parsed.value);
  }
  if (items.length === 0) return { ok: false, error: "Add at least one film." };
  if (items.length > 20) return { ok: false, error: "That’s more film lines than one shipment can hold." };

  return {
    ok: true,
    value: {
      shipped_on: shippedOn.value,
      tracking_number: tracking.value,
      notes: notes.value,
      order_id: orderId.value,
      items,
    },
  };
}

function parseShipmentItem(line: unknown): ParseOk<ShipmentItemDraft | null> | ParseErr {
  if (!isRecord(line)) return { ok: false, error: "A film line could not be read." };
  const nameBlank = typeof line.film_name !== "string" || !line.film_name.trim();
  const formatBlank = line.format == null || (typeof line.format === "string" && !line.format.trim());
  const quantityBlank = line.quantity === "" || line.quantity === undefined || line.quantity === null;
  const quantityIsDefault = quantityBlank || line.quantity === 1 || line.quantity === "1";
  if (nameBlank && formatBlank && quantityIsDefault) return { ok: true, value: null };
  if (line.format != null && typeof line.format !== "string") {
    return { ok: false, error: "The format needs to be text." };
  }

  const name = requiredText(line.film_name, 120, "Add the film name.", "That film name is too long.");
  if (!name.ok) return name;

  const format = optionalText(line.format, 40, "The format");
  if (!format.ok) return format;

  const quantity = parseQuantity(quantityBlank ? 1 : line.quantity);
  if (!quantity.ok) return quantity;

  return {
    ok: true,
    value: {
      film_name: name.value,
      format: format.value,
      quantity: quantity.value,
    },
  };
}

function optionalOrderId(value: unknown): ParseOk<string | null> | ParseErr {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string" || !UUID_PATTERN.test(value.trim())) {
    return { ok: false, error: "Pick an order from this subscriber, or leave the shipment unlinked." };
  }
  return { ok: true, value: value.trim() };
}

function requiredDate(value: unknown, emptyMessage: string): ParseOk<string> | ParseErr {
  if (typeof value !== "string" || !value.trim()) return { ok: false, error: emptyMessage };
  const day = parseDateOnly(value);
  if (!day) return { ok: false, error: "That date doesn’t look like a real calendar day." };
  return { ok: true, value: day };
}

function requiredText(
  value: unknown,
  max: number,
  emptyMessage: string,
  tooLong = "That name is too long.",
): ParseOk<string> | ParseErr {
  if (typeof value !== "string") return { ok: false, error: emptyMessage };
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return { ok: false, error: emptyMessage };
  if (trimmed.length > max) return { ok: false, error: tooLong };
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
