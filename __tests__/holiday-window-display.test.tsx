import { existsSync, statSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import DisplayPlayer from "../components/display/DisplayPlayer";
import HolidayWindowScreen from "../components/display/HolidayWindowScreen";
import { publicPayloadForDisplay, type DisplayPayload } from "../lib/display";
import { displayNeedsOpenSignStats } from "../lib/display-screen";
import {
  HOLIDAY_WINDOW_CLOSED_TODAY_SRC,
  HOLIDAY_WINDOW_END,
  HOLIDAY_WINDOW_HOURS_ONLY_SRC,
  HOLIDAY_WINDOW_OPEN_SRC,
  HOLIDAY_WINDOW_START,
  holidayWindowGraphic,
  holidayWindowSrc,
  nextHolidayWindowBoundary,
} from "../lib/holiday-window-display";
import { FRONT_WINDOW_SLUG, shouldShowOpenSign } from "../lib/shop-hours";
import { nyWallTimeToUtc } from "../lib/studio-calendar";

function at(month: number, day: number, hour: number, minute = 0, year = 2026): Date {
  return nyWallTimeToUtc(year, month, day, hour, minute);
}

const DEC_21_1159 = at(12, 21, 11, 59);
const DEC_21_1200 = at(12, 21, 12, 0);
const DEC_21_1659 = at(12, 21, 16, 59);
const DEC_21_1700 = at(12, 21, 17, 0);
const DEC_22_1200 = at(12, 22, 12, 0);
const DEC_23_1700 = at(12, 23, 17, 0);
const DEC_24_0959 = at(12, 24, 9, 59);
const DEC_24_1000 = at(12, 24, 10, 0);
const DEC_24_1200 = at(12, 24, 12, 0);
const DEC_24_1730 = at(12, 24, 17, 30);
const DEC_25_2359 = at(12, 25, 23, 59);
const DEC_26_0000 = at(12, 26, 0, 0);
const DEC_26_1130 = at(12, 26, 11, 30);
const DEC_26_1200 = at(12, 26, 12, 0);
const DEC_26_2359 = at(12, 26, 23, 59);
const DEC_27_0000 = at(12, 27, 0, 0);
const DEC_30_2359 = at(12, 30, 23, 59);
const DEC_31_0000 = at(12, 31, 0, 0);
const DEC_31_1659 = at(12, 31, 16, 59);
const DEC_31_1800 = at(12, 31, 18, 0);
const DEC_31_1900 = at(12, 31, 19, 0);
const DEC_31_2000 = at(12, 31, 20, 0);
const JAN_1_0000 = at(1, 1, 0, 0, 2027);
const BEFORE_HOLIDAY = at(12, 20, 18, 0);

const idle: DisplayPayload = {
  mode: "film_stats",
  theme: "yours-dark",
  refreshSeconds: 30,
  buildId: "dev",
  data: { rollsProcessing: 4 },
  openSign: "auto",
  showOpenSign: true,
  openSignStats: {
    rollsProcessing: 4,
    receivedToday: 1,
    receivedThisWeek: 2,
    scansSentToday: 1,
    scansSentThisWeek: 2,
    averageColorTurnaroundDays: 4,
    averageBwTurnaroundDays: null,
    nextLabRun: "Friday 12:00 PM",
  },
};

function paint(now: Date, slug = FRONT_WINDOW_SLUG, payload: DisplayPayload = idle) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  return renderToStaticMarkup(
    <DisplayPlayer
      slug={slug}
      orientation={slug === FRONT_WINDOW_SLUG ? "landscape" : "portrait"}
      initial={payload}
      loadedBuildId="dev"
      preview
    />,
  );
}

describe("holiday window schedule", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps both 1920x1080 stills in public/display", () => {
    expect(existsSync("public/display/holiday-2026-hours-only.png")).toBe(true);
    expect(existsSync("public/display/holiday-2026-open.png")).toBe(true);
    expect(existsSync("public/display/holiday-2026-closed-today.png")).toBe(true);
    expect(statSync("public/display/holiday-2026-hours-only.png").size).toBeGreaterThan(10_000);
    expect(statSync("public/display/holiday-2026-open.png").size).toBeGreaterThan(10_000);
    expect(statSync("public/display/holiday-2026-closed-today.png").size).toBeGreaterThan(10_000);
    expect(holidayWindowSrc("hours-only")).toBe(HOLIDAY_WINDOW_HOURS_ONLY_SRC);
    expect(holidayWindowSrc("open")).toBe(HOLIDAY_WINDOW_OPEN_SRC);
    expect(holidayWindowSrc("closed-today")).toBe(HOLIDAY_WINDOW_CLOSED_TODAY_SRC);
    expect(HOLIDAY_WINDOW_START.toISOString()).toBe("2026-12-21T05:00:00.000Z");
    expect(HOLIDAY_WINDOW_END.toISOString()).toBe("2027-01-01T05:00:00.000Z");
  });

  it("covers the listed open and closed boundaries on the front window only", () => {
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, BEFORE_HOLIDAY)).toBeNull();
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_21_1159)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_21_1200)).toBe("open");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_21_1659)).toBe("open");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_21_1700)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_22_1200)).toBe("open");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_23_1700)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_24_0959)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_24_1000)).toBe("open");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_24_1200)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_24_1730)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_25_2359)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_26_0000)).toBe("closed-today");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_26_1130)).toBe("closed-today");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_26_1200)).toBe("closed-today");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_26_2359)).toBe("closed-today");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_27_0000)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_30_2359)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_31_0000)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_31_1659)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_31_1800)).toBeNull();
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_31_1900)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, DEC_31_2000)).toBe("hours-only");
    expect(holidayWindowGraphic(FRONT_WINDOW_SLUG, JAN_1_0000)).toBeNull();

    expect(holidayWindowGraphic("studio-vertical", DEC_21_1200)).toBeNull();
    expect(holidayWindowGraphic("studio-vertical", DEC_24_1730)).toBeNull();
    expect(holidayWindowGraphic("studio-vertical", DEC_26_1200)).toBeNull();
    expect(holidayWindowGraphic("studio-vertical", DEC_31_2000)).toBeNull();
    expect(holidayWindowGraphic("lobby", DEC_26_0000)).toBeNull();
    expect(holidayWindowGraphic(null, DEC_26_1130)).toBeNull();
  });

  it("names the next graphic change so the kiosk can switch without a reload", () => {
    expect(nextHolidayWindowBoundary(BEFORE_HOLIDAY)?.toISOString()).toBe(HOLIDAY_WINDOW_START.toISOString());
    expect(nextHolidayWindowBoundary(DEC_21_1159)?.toISOString()).toBe(DEC_21_1200.toISOString());
    expect(nextHolidayWindowBoundary(DEC_21_1200)?.toISOString()).toBe(DEC_21_1700.toISOString());
    expect(nextHolidayWindowBoundary(DEC_21_1700)?.toISOString()).toBe(DEC_22_1200.toISOString());
    expect(nextHolidayWindowBoundary(DEC_24_1000)?.toISOString()).toBe(DEC_24_1200.toISOString());
    expect(nextHolidayWindowBoundary(DEC_24_1730)?.toISOString()).toBe(DEC_26_0000.toISOString());
    expect(nextHolidayWindowBoundary(DEC_25_2359)?.toISOString()).toBe(DEC_26_0000.toISOString());
    expect(nextHolidayWindowBoundary(DEC_26_0000)?.toISOString()).toBe(DEC_27_0000.toISOString());
    expect(nextHolidayWindowBoundary(DEC_26_2359)?.toISOString()).toBe(DEC_27_0000.toISOString());
    expect(nextHolidayWindowBoundary(DEC_27_0000)?.toISOString()).toBe(at(12, 31, 17, 0).toISOString());
    expect(nextHolidayWindowBoundary(DEC_31_1800)?.toISOString()).toBe(DEC_31_1900.toISOString());
    expect(nextHolidayWindowBoundary(DEC_31_2000)?.toISOString()).toBe(JAN_1_0000.toISOString());
    expect(nextHolidayWindowBoundary(JAN_1_0000)).toBeNull();
  });

  it("hides the regular Open sign while a holiday graphic is up", () => {
    const front = { slug: FRONT_WINDOW_SLUG, setting: "auto" as const, mode: "film_stats" };
    expect(shouldShowOpenSign({ ...front, now: DEC_24_1730 })).toBe(false);
    expect(shouldShowOpenSign({ ...front, now: DEC_26_1200 })).toBe(false);
    expect(shouldShowOpenSign({ ...front, setting: "on", now: DEC_21_1159 })).toBe(false);
    expect(shouldShowOpenSign({ ...front, now: DEC_31_1800 })).toBe(true);
    expect(shouldShowOpenSign({ ...front, now: DEC_31_2000 })).toBe(false);
    expect(shouldShowOpenSign({ ...front, now: JAN_1_0000 })).toBe(false);
    expect(shouldShowOpenSign({
      slug: "studio-vertical",
      setting: "on",
      mode: "idle",
      now: DEC_21_1200,
    })).toBe(false);

    const frontRow = {
      slug: FRONT_WINDOW_SLUG,
      mode: "film_stats",
      theme: "yours-dark",
      is_enabled: true,
      show_open_sign: true,
      override_mode: null,
      override_payload: null,
    };
    expect(displayNeedsOpenSignStats(frontRow, DEC_21_1200)).toBe(false);
    expect(displayNeedsOpenSignStats(frontRow, DEC_24_1730)).toBe(false);
    expect(displayNeedsOpenSignStats(frontRow, DEC_31_1800)).toBe(true);
    expect(displayNeedsOpenSignStats(frontRow, JAN_1_0000)).toBe(true);
  });
});

describe("holiday window rendering", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("letterboxes the still on black and fills the front window", () => {
    const hours = renderToStaticMarkup(<HolidayWindowScreen graphic="hours-only" />);
    expect(hours).toContain(`src="${HOLIDAY_WINDOW_HOURS_ONLY_SRC}"`);
    expect(hours).toContain("object-contain");
    expect(hours).toContain("bg-black");
    expect(hours).toContain('data-display-mode="holiday_window"');
    expect(hours).toContain('data-holiday-graphic="hours-only"');
    expect(hours).not.toContain("object-fill");

    const closedToday = renderToStaticMarkup(<HolidayWindowScreen graphic="closed-today" />);
    expect(closedToday).toContain(`src="${HOLIDAY_WINDOW_CLOSED_TODAY_SRC}"`);
    expect(closedToday).toContain("object-contain");
    expect(closedToday).toContain("bg-black");
    expect(closedToday).toContain('data-display-mode="holiday_window"');
    expect(closedToday).toContain('data-holiday-graphic="closed-today"');
    expect(closedToday).toContain('alt="Retail closed today, Saturday, Dec 26"');
    expect(closedToday).not.toContain("object-fill");

    const open = paint(DEC_21_1200);
    expect(open).toContain(`src="${HOLIDAY_WINDOW_OPEN_SRC}"`);
    expect(open).toContain("object-contain");
    expect(open).toContain("bg-black");
    expect(open).toContain('data-holiday-graphic="open"');
    expect(open).not.toContain(">OPEN<");
    expect(open).not.toContain("data-open-sign-stats");
    expect(open).not.toContain("data-stat=\"rolls-processing\"");
    expect(open).not.toContain("Welcome");
    expect(open).not.toContain("Wi-Fi");
  });

  it("switches the front window at the holiday boundaries", () => {
    expect(paint(DEC_21_1159)).toContain(`src="${HOLIDAY_WINDOW_HOURS_ONLY_SRC}"`);
    expect(paint(DEC_21_1200)).toContain(`src="${HOLIDAY_WINDOW_OPEN_SRC}"`);
    expect(paint(DEC_21_1700)).toContain(`src="${HOLIDAY_WINDOW_HOURS_ONLY_SRC}"`);
    expect(paint(DEC_24_1000)).toContain(`src="${HOLIDAY_WINDOW_OPEN_SRC}"`);

    const christmasEveEvening = paint(DEC_24_1730);
    expect(christmasEveEvening).toContain(`src="${HOLIDAY_WINDOW_HOURS_ONLY_SRC}"`);
    expect(christmasEveEvening).not.toContain("data-display-mode=\"open_sign\"");
    expect(christmasEveEvening).not.toContain(">OPEN<");

    const saturday = paint(DEC_26_1200);
    expect(saturday).toContain(`src="${HOLIDAY_WINDOW_CLOSED_TODAY_SRC}"`);
    expect(saturday).toContain('data-holiday-graphic="closed-today"');
    expect(saturday).not.toContain("data-display-mode=\"open_sign\"");
    expect(saturday).not.toContain(HOLIDAY_WINDOW_HOURS_ONLY_SRC);

    expect(paint(DEC_25_2359)).toContain(`src="${HOLIDAY_WINDOW_HOURS_ONLY_SRC}"`);
    expect(paint(DEC_26_0000)).toContain(`src="${HOLIDAY_WINDOW_CLOSED_TODAY_SRC}"`);
    expect(paint(DEC_27_0000)).toContain(`src="${HOLIDAY_WINDOW_HOURS_ONLY_SRC}"`);

    const dec31Open = paint(DEC_31_1800);
    expect(dec31Open).toContain("data-display-mode=\"open_sign\"");
    expect(dec31Open).toContain(">OPEN<");
    expect(dec31Open).not.toContain(HOLIDAY_WINDOW_HOURS_ONLY_SRC);
    expect(dec31Open).not.toContain(HOLIDAY_WINDOW_OPEN_SRC);

    const dec31Night = paint(DEC_31_2000);
    expect(dec31Night).toContain(`src="${HOLIDAY_WINDOW_HOURS_ONLY_SRC}"`);
    expect(dec31Night).not.toContain("data-display-mode=\"open_sign\"");

    const newYear = paint(JAN_1_0000);
    expect(newYear).not.toContain("holiday_window");
    expect(newYear).not.toContain(HOLIDAY_WINDOW_HOURS_ONLY_SRC);
    expect(newYear).toContain("data-stat=\"rolls-processing\"");
  });

  it("leaves studio-vertical on its normal screen", () => {
    const studio = paint(DEC_21_1200, "studio-vertical", {
      mode: "idle",
      theme: "crt-green",
      refreshSeconds: 30,
      buildId: "dev",
      data: {},
    });
    expect(studio).not.toContain("holiday_window");
    expect(studio).not.toContain(HOLIDAY_WINDOW_OPEN_SRC);
    expect(studio).not.toContain(HOLIDAY_WINDOW_HOURS_ONLY_SRC);
    expect(studio).not.toContain(HOLIDAY_WINDOW_CLOSED_TODAY_SRC);
    expect(studio).toContain("data-display-safe-inset=\"222\"");

    const studioSaturday = paint(DEC_26_1200, "studio-vertical", {
      mode: "idle",
      theme: "crt-green",
      refreshSeconds: 30,
      buildId: "dev",
      data: {},
    });
    expect(studioSaturday).not.toContain("holiday_window");
    expect(studioSaturday).not.toContain(HOLIDAY_WINDOW_CLOSED_TODAY_SRC);
  });

  it("does not change the stored front-window payload mode", () => {
    const payload = publicPayloadForDisplay({
      slug: FRONT_WINDOW_SLUG,
      mode: "film_stats",
      theme: "yours-dark",
      is_enabled: true,
      override_mode: null,
      override_payload: null,
      show_open_sign: true,
    }, {
      now: DEC_21_1200,
      film: { rollsProcessing: 4 },
    });
    expect(payload.mode).toBe("film_stats");
    expect(payload.openSign).toBe("auto");
    expect(JSON.stringify(payload)).not.toMatch(/holiday-2026|Wi-Fi|reward/i);
  });
});
