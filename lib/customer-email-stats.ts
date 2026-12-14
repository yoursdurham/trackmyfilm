import { isBlankRoll } from "./blank-roll";
import { parseDateOnly } from "./dropoff-date";
import { correctFilmStockSpelling } from "./film-stocks";
import type { FilmOrder } from "./types";

const SHOP_TIME_ZONE = "America/New_York";
const DAY_MS = 24 * 60 * 60 * 1000;

export type CustomerEmailStats = {
  rolls_dropped_off: string;
  top_stock: string;
  days_since_first_drop: string;
};

export const EMPTY_CUSTOMER_EMAIL_STATS: CustomerEmailStats = {
  rolls_dropped_off: "",
  top_stock: "",
  days_since_first_drop: "",
};

/** Big line and small line for the third cell of the email footer. */
export type LastDropStat = {
  days_since_last_drop: string;
  days_since_last_drop_label: string;
};

export const EMPTY_LAST_DROP_STAT: LastDropStat = {
  days_since_last_drop: "",
  days_since_last_drop_label: "",
};

/**
 * A first drop keeps the three-column footer. The big line says "first" and
 * the small line says "drop with us!", which reads as one phrase. Hiding the
 * cell would need a conditional the published templates cannot do.
 */
const FIRST_DROP_STAT: LastDropStat = {
  days_since_last_drop: "first",
  days_since_last_drop_label: "drop with us!",
};

const LAST_DROP_LABEL = "days since your last drop";
const LAST_DROP_LABEL_ONE = "day since your last drop";

type StockHit = {
  count: number;
  at: number;
  index: number;
};

function calendarKeyInShopZone(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

/** Date-only values are already shop calendar dates. Timestamps convert to America/New_York. */
function shopCalendarKey(raw: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return calendarKeyInShopZone(new Date(parsed));
}

function wholeDaysUntilToday(startKey: string, now: Date): number {
  const todayKey = calendarKeyInShopZone(now);
  const start = Date.parse(`${startKey}T00:00:00Z`);
  const today = Date.parse(`${todayKey}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(today)) return 0;
  return Math.max(0, Math.round((today - start) / DAY_MS));
}

function recencyMillis(order: FilmOrder): number {
  const raw = order.received_by_yours_at || order.created_at || order.dropoff_date;
  if (!raw) return 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const noon = Date.parse(`${raw}T12:00:00Z`);
    return Number.isNaN(noon) ? 0 : noon;
  }
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function countedRolls(order: FilmOrder): { stock: string; index: number }[] {
  if (order.roll_details?.length) {
    const kept = order.roll_details
      .map((roll, index) => ({ roll, index }))
      .filter(({ roll }) => !isBlankRoll(roll));
    const anyRollStock = kept.some((entry) => Boolean(entry.roll.film_stock?.trim()));
    const orderStock = correctFilmStockSpelling(order.film_stock?.trim() ?? "");
    return kept.map(({ roll, index }) => ({
      stock: correctFilmStockSpelling(roll.film_stock?.trim() || (anyRollStock ? "" : orderStock)),
      index,
    }));
  }

  const count = Number.isFinite(order.roll_count) ? Math.max(0, Math.floor(order.roll_count)) : 0;
  const stock = correctFilmStockSpelling(order.film_stock?.trim() ?? "");
  return Array.from({ length: count }, (_, index) => ({ stock, index }));
}

function rememberStock(hits: Map<string, StockHit>, stock: string, at: number, index: number) {
  const existing = hits.get(stock);
  if (!existing) {
    hits.set(stock, { count: 1, at, index });
    return;
  }
  existing.count += 1;
  if (at > existing.at || (at === existing.at && index > existing.index)) {
    existing.at = at;
    existing.index = index;
  }
}

function topStock(orders: FilmOrder[]): string {
  const hits = new Map<string, StockHit>();
  for (const order of orders) {
    const at = recencyMillis(order);
    for (const roll of countedRolls(order)) {
      if (!roll.stock) continue;
      rememberStock(hits, roll.stock, at, roll.index);
    }
  }

  let bestStock = "";
  let best: StockHit | null = null;
  for (const [stock, hit] of hits) {
    if (
      !best
      || hit.count > best.count
      || (hit.count === best.count && (hit.at > best.at || (hit.at === best.at && hit.index > best.index)))
    ) {
      best = hit;
      bestStock = stock;
    }
  }
  return bestStock;
}

function calendarDaysBetween(earlierKey: string, laterKey: string): number {
  const start = Date.parse(`${earlierKey}T00:00:00Z`);
  const end = Date.parse(`${laterKey}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.round((end - start) / DAY_MS));
}

/**
 * The shop drop-off day. A stored YYYY-MM-DD wins. Otherwise the received
 * timestamp, then created_at, in America/New_York.
 */
function dropoffCalendarKey(order: FilmOrder): string | null {
  const fromDropoff = parseDateOnly(order.dropoff_date);
  if (fromDropoff) return fromDropoff;
  const raw = order.received_by_yours_at || order.created_at;
  if (!raw) return null;
  return shopCalendarKey(raw);
}

type DropMoment = {
  key: string;
  at: number;
  dropoffNumber: number;
  id: string;
};

function dropMoment(order: FilmOrder): DropMoment | null {
  const key = dropoffCalendarKey(order);
  if (!key) return null;
  const dropoffNumber = Number.isFinite(order.dropoff_number) ? order.dropoff_number : 0;
  return { key, at: recencyMillis(order), dropoffNumber, id: order.id };
}

/** Negative when `left` happened before `right`. */
function compareDropMoments(left: DropMoment, right: DropMoment): number {
  if (left.key !== right.key) return left.key < right.key ? -1 : 1;
  if (left.at !== right.at) return left.at < right.at ? -1 : 1;
  if (left.dropoffNumber !== right.dropoffNumber) {
    return left.dropoffNumber < right.dropoffNumber ? -1 : 1;
  }
  if (left.id !== right.id) return left.id < right.id ? -1 : 1;
  return 0;
}

/**
 * Days between this email's drop-off date and the customer's most recent
 * earlier drop. The label is "day" for a one-day gap. A customer with no
 * earlier drop gets "first" / "drop with us!" rather than 0. A gap we cannot
 * place stays blank.
 */
export function daysSinceLastDrop(orders: FilmOrder[], current: FilmOrder): LastDropStat {
  const currentMoment = dropMoment(current);
  if (!currentMoment) {
    const hasAnotherOrder = orders.some((order) => order.id !== current.id);
    return hasAnotherOrder ? { ...EMPTY_LAST_DROP_STAT } : { ...FIRST_DROP_STAT };
  }

  let previous: DropMoment | null = null;
  for (const order of orders) {
    if (order.id === current.id) continue;
    const moment = dropMoment(order);
    if (!moment || compareDropMoments(moment, currentMoment) >= 0) continue;
    if (!previous || compareDropMoments(moment, previous) > 0) previous = moment;
  }

  if (!previous) return { ...FIRST_DROP_STAT };

  const days = calendarDaysBetween(previous.key, currentMoment.key);
  if (days === 1) {
    return {
      days_since_last_drop: "1",
      days_since_last_drop_label: LAST_DROP_LABEL_ONE,
    };
  }
  return {
    days_since_last_drop: String(days),
    days_since_last_drop_label: LAST_DROP_LABEL,
  };
}

function earliestDropKey(orders: FilmOrder[]): string | null {
  let earliest: string | null = null;
  for (const order of orders) {
    const raw = order.received_by_yours_at || order.created_at;
    if (!raw) continue;
    const key = shopCalendarKey(raw);
    if (!key) continue;
    if (!earliest || key < earliest) earliest = key;
  }
  return earliest;
}

/**
 * Per-customer figures for Resend. Blank rolls are left out of the roll total
 * and the stock tally. A first order still returns numbers, including "0" days.
 */
export function computeCustomerEmailStats(
  orders: FilmOrder[],
  now: Date = new Date(),
): CustomerEmailStats {
  if (!orders.length) return { ...EMPTY_CUSTOMER_EMAIL_STATS };

  const rolls = orders.reduce((sum, order) => sum + countedRolls(order).length, 0);
  const firstKey = earliestDropKey(orders);

  return {
    rolls_dropped_off: String(rolls),
    top_stock: topStock(orders),
    days_since_first_drop: firstKey ? String(wholeDaysUntilToday(firstKey, now)) : "",
  };
}
