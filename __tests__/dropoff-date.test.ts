import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import { distinctOrderDateLabel, formatDropoffDate, parseDateOnly, todayDateOnly } from "../lib/dropoff-date";

describe("formatDropoffDate", () => {
  it("shows the stored calendar day for a date-only drop-off", () => {
    expect(formatDropoffDate("2026-12-06")).toBe("Dec 6, 2026");
    expect(formatDropoffDate("2026-12-06", "M/d/yyyy")).toBe("12/6/2026");
    expect(formatDropoffDate("2026-01-05")).toBe("Jan 5, 2026");
    expect(formatDropoffDate(" 2024-02-29 ")).toBe("Feb 29, 2024");
  });

  it("does not follow the previous-day shift from UTC midnight", () => {
    const utcMidnight = new Date("2026-12-06");
    expect(utcMidnight.toISOString()).toBe("2026-12-06T00:00:00.000Z");
    expect(formatDropoffDate("2026-12-06")).toBe("Dec 6, 2026");

    // West of UTC, local formatters print Dec 5. This is the modal bug.
    if (utcMidnight.getTimezoneOffset() > 0) {
      expect(utcMidnight.getDate()).toBe(5);
      expect(format(utcMidnight, "MMM d, yyyy")).toBe("Dec 5, 2026");
    }
  });

  it("still formats timestamps in local time", () => {
    const stamp = "2026-12-06T18:30:00.000Z";
    expect(formatDropoffDate(stamp)).toBe(format(new Date(stamp), "MMM d, yyyy"));
    expect(formatDropoffDate(stamp, "M/d/yyyy")).toBe(format(new Date(stamp), "M/d/yyyy"));
  });

  it("leaves empty and unreadable values alone", () => {
    expect(formatDropoffDate(null)).toBe("");
    expect(formatDropoffDate("")).toBe("");
    expect(formatDropoffDate("not-a-date")).toBe("not-a-date");
    expect(formatDropoffDate("2026-02-31")).toBe("2026-02-31");
  });
});

describe("todayDateOnly", () => {
  it("uses the America/New_York calendar day, including after UTC midnight", () => {
    expect(todayDateOnly(new Date("2026-12-07T03:30:00.000Z"))).toBe("2026-12-06");
    expect(todayDateOnly(new Date("2026-07-07T03:30:00.000Z"))).toBe("2026-07-06");
    expect(todayDateOnly(new Date("2026-12-07T05:30:00.000Z"))).toBe("2026-12-07");
  });
});

describe("distinctOrderDateLabel", () => {
  it("shows a different Squarespace day and hides the same day or a missing one", () => {
    expect(distinctOrderDateLabel("2026-10-03", "2026-12-07")).toBe("Oct 3, 2026");
    expect(distinctOrderDateLabel("2026-12-07", "2026-12-07")).toBeNull();
    expect(distinctOrderDateLabel(null, "2026-12-07")).toBeNull();
    expect(distinctOrderDateLabel("2026-02-31", "2026-12-07")).toBeNull();
    expect(parseDateOnly("2026-10-03")).toBe("2026-10-03");
  });
});
