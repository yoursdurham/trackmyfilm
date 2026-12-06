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
