/**
 * Temporary front-window holiday graphics for late December 2026.
 * Hardcoded windows, no database toggle. After 2027-01-01 00:00
 * America/New_York the regular front-window schedule resumes on its own.
 *
 * This module is imported by the kiosk player, so it must stay free of
 * Node-only calendar code.
 */

export const HOLIDAY_WINDOW_SLUG = "front-window";
export const HOLIDAY_WINDOW_TIME_ZONE = "America/New_York";

export const HOLIDAY_WINDOW_HOURS_ONLY_SRC = "/display/holiday-2026-hours-only.png";
export const HOLIDAY_WINDOW_OPEN_SRC = "/display/holiday-2026-open.png";
export const HOLIDAY_WINDOW_CLOSED_TODAY_SRC = "/display/holiday-2026-closed-today.png";

export type HolidayWindowGraphic = "open" | "hours-only" | "closed-today";

function nyParts(date: Date) {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: HOLIDAY_WINDOW_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const bag: Record<string, string> = {};
  for (const part of formatted) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour === "24" ? "0" : bag.hour),
    minute: Number(bag.minute),
    second: Number(bag.second),
  };
}

function offsetMs(instant: Date): number {
  const parts = nyParts(instant);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - instant.getTime();
}

/** Wall-clock time in America/New_York as an absolute instant. */
function ny(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  let result = guess - offsetMs(new Date(guess));
  result = guess - offsetMs(new Date(result));
  return new Date(result);
}

/** Inclusive start of the holiday takeover. */
export const HOLIDAY_WINDOW_START = ny(2026, 12, 21);
/** Exclusive end: regular front-window behavior from this instant. */
export const HOLIDAY_WINDOW_END = ny(2027, 1, 1);

const HOLIDAY_OPEN_WINDOWS = [
  { start: ny(2026, 12, 21, 12), end: ny(2026, 12, 21, 17) },
  { start: ny(2026, 12, 22, 12), end: ny(2026, 12, 22, 17) },
  { start: ny(2026, 12, 23, 12), end: ny(2026, 12, 23, 17) },
  { start: ny(2026, 12, 24, 10), end: ny(2026, 12, 24, 12) },
] as const;

/** Saturday Dec 26: Retail closed today, Saturday, Dec 26. Whole America/New_York day. */
const CLOSED_TODAY_START = ny(2026, 12, 26);
const CLOSED_TODAY_END = ny(2026, 12, 27);

/** Thursday Dec 31 uses the regular 5–7 PM open sign. */
const DEC_31_OPEN_START = ny(2026, 12, 31, 17);
const DEC_31_OPEN_END = ny(2026, 12, 31, 19);

const HOLIDAY_BOUNDARIES = [
  HOLIDAY_WINDOW_START,
  ...HOLIDAY_OPEN_WINDOWS.flatMap((window) => [window.start, window.end]),
  CLOSED_TODAY_START,
  CLOSED_TODAY_END,
  DEC_31_OPEN_START,
  DEC_31_OPEN_END,
  HOLIDAY_WINDOW_END,
] as const;

function inRange(now: Date, start: Date, end: Date): boolean {
  const time = now.getTime();
  return time >= start.getTime() && time < end.getTime();
}

/**
 * Which holiday graphic the front window should show, if any.
 * Other slugs always get null. Null also means the regular schedule.
 */
export function holidayWindowGraphic(
  slug: string | null | undefined,
  now: Date,
): HolidayWindowGraphic | null {
  if (slug !== HOLIDAY_WINDOW_SLUG) return null;
  if (!inRange(now, HOLIDAY_WINDOW_START, HOLIDAY_WINDOW_END)) return null;
  if (inRange(now, DEC_31_OPEN_START, DEC_31_OPEN_END)) return null;
  if (inRange(now, CLOSED_TODAY_START, CLOSED_TODAY_END)) return "closed-today";
  if (HOLIDAY_OPEN_WINDOWS.some((window) => inRange(now, window.start, window.end))) {
    return "open";
  }
  return "hours-only";
}

export function holidayWindowSrc(graphic: HolidayWindowGraphic): string {
  if (graphic === "open") return HOLIDAY_WINDOW_OPEN_SRC;
  if (graphic === "closed-today") return HOLIDAY_WINDOW_CLOSED_TODAY_SRC;
  return HOLIDAY_WINDOW_HOURS_ONLY_SRC;
}

/** Next instant the holiday graphic appears, changes, or lifts. */
export function nextHolidayWindowBoundary(now: Date): Date | null {
  const time = now.getTime();
  if (time >= HOLIDAY_WINDOW_END.getTime()) return null;
  for (const instant of HOLIDAY_BOUNDARIES) {
    if (instant.getTime() > time) return instant;
  }
  return null;
}
