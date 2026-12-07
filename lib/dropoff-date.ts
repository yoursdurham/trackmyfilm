import { format } from "date-fns";

/**
 * Postgres `dropoff_date` is a date, stored and returned as YYYY-MM-DD.
 * `new Date("YYYY-MM-DD")` parses that as UTC midnight. Formatting it in
 * America/New_York (or any timezone behind UTC) shows the previous calendar day.
 * Date-only values are formatted from the stored year, month, and day instead.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export type DropoffDatePattern = "MMM d, yyyy" | "M/d/yyyy";

function calendarParts(value: string): { year: number; month: number; day: number } | null {
  const match = DATE_ONLY.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatParts(parts: { year: number; month: number; day: number }, pattern: DropoffDatePattern): string {
  if (pattern === "M/d/yyyy") return `${parts.month}/${parts.day}/${parts.year}`;
  return `${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

/** Stored calendar day for a date-only value, or null when it is not one. */
export function formatDateOnly(value: string | null | undefined, pattern: DropoffDatePattern = "MMM d, yyyy"): string | null {
  if (!value) return null;
  const parts = calendarParts(value);
  if (!parts) return null;
  return formatParts(parts, pattern);
}

/** YYYY-MM-DD when `value` is a real calendar day, otherwise null. */
export function parseDateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const parts = calendarParts(value);
  if (!parts) return null;
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

const SHOP_TIME_ZONE = "America/New_York";

/**
 * Today's calendar day in America/New_York, as YYYY-MM-DD.
 * This is the shop day, not UTC from `toISOString()`.
 */
export function todayDateOnly(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SHOP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) return "";
  return `${year}-${month}-${day}`;
}

/**
 * Formatted Squarespace order day, only when it is stored and is not the
 * same calendar day as the drop-off. Same day, missing, or invalid stays hidden.
 */
export function distinctOrderDateLabel(
  orderDate: string | null | undefined,
  dropoffDate: string | null | undefined,
  pattern: DropoffDatePattern = "MMM d, yyyy",
): string | null {
  const orderKey = parseDateOnly(orderDate);
  if (!orderKey) return null;
  if (orderKey === parseDateOnly(dropoffDate)) return null;
  return formatDateOnly(orderKey, pattern);
}

/**
 * Display a drop-off date. Date-only values keep the stored calendar day.
 * Full timestamps still format in the viewer's local timezone.
 */
export function formatDropoffDate(value: string | null | undefined, pattern: DropoffDatePattern = "MMM d, yyyy"): string {
  if (!value) return "";
  const trimmed = value.trim();
  const dateOnly = formatDateOnly(trimmed, pattern);
  if (dateOnly) return dateOnly;
  // An impossible calendar day still matches YYYY-MM-DD. Don't pass it to
  // `new Date`, which can overflow into another month and shift again.
  if (DATE_ONLY.test(trimmed)) return trimmed;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return format(parsed, pattern);
}
