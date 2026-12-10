/**
 * Copy and dates for the subscriber codes email.
 * Safe to import from client components. The HTML template stays on the server.
 */

export const SUBSCRIBER_CODES_SUBJECT = "Your subscriber codes from Yours,";
export const SUBSCRIBER_CODES_TEMPLATE = "subscriber_codes";

const SHOP_TIME_ZONE = "America/New_York";
const PLACEHOLDER_NAME = /[{}]|IMAGE_URL_HERE/i;
const PREVIEW_NAME = /^[A-Za-z][A-Za-z'’. -]{0,39}$/;

/** First word of the subscriber name. Empty or placeholder-like names become "there". */
export function subscriberFirstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first || PLACEHOLDER_NAME.test(first)) return "there";
  return first;
}

/** Sample greeting for the staff preview page. A missing or odd name stays "Alex". */
export function codesEmailPreviewName(value: string | null | undefined): string {
  if (!value?.trim()) return "Alex";
  const first = subscriberFirstName(value);
  if (!PREVIEW_NAME.test(first)) return "Alex";
  return first;
}

/** Calendar day in America/New_York, such as "Dec 10, 2026". */
export function formatCodesEmailSentOn(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: SHOP_TIME_ZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(parsed)).replace(/[\u202f\u00a0]/g, " ");
}

export function codesEmailSentLabel(value: string | null | undefined): string | null {
  const day = formatCodesEmailSentOn(value);
  return day ? `Codes email sent ${day}` : null;
}
