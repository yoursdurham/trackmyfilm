import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  activePlanCounts,
  describeActiveSubscribers,
  freePrintMonthTaken,
  freePrintsThisMonth,
  parsePerkDraft,
  parseSubscriberDraft,
  perkHistory,
  shopMonthKey,
  sortSubscribers,
  type SubscriberPerkUse,
  type SubscriptionPlan,
  type SubscriberStatus,
} from "@/lib/film-subscribers";

function perk(overrides: Partial<SubscriberPerkUse> = {}): SubscriberPerkUse {
  return {
    id: "perk-1",
    subscriber_id: "sub-1",
    perk_code: "SUBFREEPRINTS",
    used_on: "2026-03-01",
    film_order_id: null,
    order_number: null,
    notes: null,
    ...overrides,
  };
}

describe("free prints this month", () => {
  // 2026-03-01 04:30 UTC is still Feb 28 in America/New_York (EST, UTC-5).
  const stillFebruary = new Date("2026-03-01T04:30:00.000Z");
  // 2026-03-01 05:00 UTC is March 1 at midnight in America/New_York.
  const marchFirst = new Date("2026-03-01T05:00:00.000Z");
  // DST ends Nov 1, 2026. 03:30 UTC is still Oct 31 evening EDT.
  const stillOctober = new Date("2026-11-01T03:30:00.000Z");
  const novemberFirst = new Date("2026-11-01T04:00:00.000Z");

  it("uses the America/New_York calendar month, not UTC midnight", () => {
    expect(shopMonthKey(stillFebruary)).toBe("2026-02");
    expect(shopMonthKey(marchFirst)).toBe("2026-03");
    expect(shopMonthKey(stillOctober)).toBe("2026-10");
    expect(shopMonthKey(novemberFirst)).toBe("2026-11");
    expect(shopMonthKey(new Date("2026-03-01T00:00:00.000Z"))).toBe("2026-02");
  });

  it("keeps a date-only perk day on its calendar month", () => {
    const marchUse = perk({ used_on: "2026-03-01", order_number: "10421" });

    expect(freePrintsThisMonth([marchUse], stillFebruary)).toEqual({
      month: "2026-02",
      available: true,
      use: null,
    });

    expect(freePrintsThisMonth([marchUse], marchFirst)).toEqual({
      month: "2026-03",
      available: false,
      use: marchUse,
    });
  });

  it("marks free prints used when the log falls in the current shop month", () => {
    const februaryUse = perk({
      id: "feb",
      used_on: "2026-02-28",
      order_number: "10002",
    });
    const status = freePrintsThisMonth([februaryUse], stillFebruary);
    expect(status.available).toBe(false);
    expect(status.use).toMatchObject({ used_on: "2026-02-28", order_number: "10002" });
    expect(freePrintsThisMonth([februaryUse], marchFirst).available).toBe(true);
  });

  it("ignores developing and printing discounts when deciding free prints", () => {
    const uses = [
      perk({ id: "dev", perk_code: "SUBDEV20", used_on: "2026-03-04", order_number: "88" }),
      perk({ id: "prints", perk_code: "SUBPRINTS40", used_on: "2026-03-04" }),
    ];
    expect(freePrintsThisMonth(uses, marchFirst).available).toBe(true);
  });

  it("returns the latest free-print log when more than one is in the month", () => {
    const earlier = perk({ id: "a", used_on: "2026-03-02", order_number: "1" });
    const later = perk({ id: "b", used_on: "2026-03-18", order_number: "2" });
    const status = freePrintsThisMonth([earlier, later], marchFirst);
    expect(status.available).toBe(false);
    expect(status.use?.id).toBe("b");
  });

  it("does not treat an impossible or timestamp string as a calendar day", () => {
    expect(freePrintsThisMonth([
      perk({ used_on: "2026-02-31" }),
      perk({ id: "stamp", used_on: "2026-03-01T00:00:00.000Z" }),
    ], marchFirst).available).toBe(true);
  });

  it("treats December 31 as December in New York, including the last evening", () => {
    const lastEvening = new Date("2027-01-01T04:30:00.000Z");
    expect(shopMonthKey(lastEvening)).toBe("2026-12");
    const use = perk({ used_on: "2026-12-31", order_number: "12" });
    expect(freePrintsThisMonth([use], lastEvening).available).toBe(false);
    expect(freePrintsThisMonth([use], new Date("2027-01-01T05:00:00.000Z")).available).toBe(true);
  });

  it("knows when a month already has a free-print log", () => {
    const uses = [perk({ used_on: "2026-03-09" })];
    expect(freePrintMonthTaken(uses, "2026-03-20")).toBe(true);
    expect(freePrintMonthTaken(uses, "2026-04-01")).toBe(false);
    expect(freePrintMonthTaken(uses, "2026-02-31")).toBe(false);
  });
});

describe("subscriber summaries", () => {
  it("counts active subscribers by plan and skips paused or canceled", () => {
    const rows: Array<{ plan: SubscriptionPlan; status: SubscriberStatus; name: string }> = [
      { plan: "35mm", status: "active", name: "Jordan" },
      { plan: "120", status: "paused", name: "Sam" },
      { plan: "polaroid", status: "active", name: "Ava" },
      { plan: "polaroid", status: "canceled", name: "Ren" },
      { plan: "35mm", status: "active", name: "Blair" },
    ];
    expect(activePlanCounts(rows)).toEqual({ "35mm": 2, "120": 0, polaroid: 1 });
    expect(describeActiveSubscribers(activePlanCounts(rows))).toBe(
      "Yours, has 3 active film subscribers: 2 on 35mm film, none on 120 film, and 1 on Polaroid.",
    );
    expect(describeActiveSubscribers({ "35mm": 0, "120": 0, polaroid: 0 })).toBe(
      "Yours, has no active film subscribers right now.",
    );
  });

  it("lists active subscribers before paused ones", () => {
    const rows = sortSubscribers([
      { status: "canceled" as const, name: "Ren" },
      { status: "active" as const, name: "Jordan" },
      { status: "active" as const, name: "ava" },
      { status: "paused" as const, name: "Sam" },
    ]);
    expect(rows.map((row) => row.name)).toEqual(["ava", "Jordan", "Sam", "Ren"]);
  });

  it("counts and orders the developing and printing history", () => {
    const uses = [
      perk({ id: "old", perk_code: "SUBDEV20", used_on: "2026-01-08", order_number: "10" }),
      perk({ id: "new", perk_code: "SUBDEV20", used_on: "2026-02-12", order_number: "20" }),
      perk({ id: "print", perk_code: "SUBPRINTS40", used_on: "2026-02-02" }),
    ];
    expect(perkHistory(uses, "SUBDEV20").map((use) => use.id)).toEqual(["new", "old"]);
    expect(perkHistory(uses, "SUBPRINTS40")).toHaveLength(1);
    expect(perkHistory(uses, "SUBFREEPRINTS")).toHaveLength(0);
  });
});

describe("subscriber form parsing", () => {
  it("normalizes a subscriber and rejects a bad plan or date", () => {
    const parsed = parseSubscriberDraft({
      name: "  Jordan   Lee ",
      email: "Jordan@Example.com",
      plan: "35mm",
      start_date: "2026-03-04",
      squarespace_order_number: "  10482 ",
      notes: "  ",
    });
    expect(parsed).toEqual({
      ok: true,
      value: {
        name: "Jordan Lee",
        email: "jordan@example.com",
        plan: "35mm",
        status: "active",
        start_date: "2026-03-04",
        squarespace_order_number: "10482",
        notes: null,
      },
    });

    expect(parseSubscriberDraft({
      name: "Jordan",
      email: "jordan@example.com",
      plan: "110",
      start_date: "2026-03-04",
    }).ok).toBe(false);

    expect(parseSubscriberDraft({
      name: "Jordan",
      email: "jordan@example.com",
      plan: "polaroid",
      start_date: "2026-02-31",
    }).ok).toBe(false);
  });

  it("defaults the perk day check to a real calendar day", () => {
    expect(parsePerkDraft({
      perk_code: "SUBDEV20",
      used_on: "2026-12-02",
      order_number: "",
    })).toEqual({
      ok: true,
      value: {
        perk_code: "SUBDEV20",
        used_on: "2026-12-02",
        order_number: null,
        notes: null,
      },
    });
    expect(parsePerkDraft({ perk_code: "FREE", used_on: "2026-12-02" }).ok).toBe(false);
  });
});

describe("subscriber migration", () => {
  it("closes both tables to anon and authenticated", () => {
    const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/036_film_subscribers.sql"), "utf8");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("force row level security");
    expect(sql).toContain("revoke all on table public.film_subscribers from public, anon, authenticated");
    expect(sql).toContain("revoke all on table public.subscriber_perk_uses from public, anon, authenticated");
    expect(sql).toContain("grant all on table public.film_subscribers to service_role");
    expect(sql).toContain("using (false)");
    expect(sql).toContain("with check (false)");
    expect(sql).not.toMatch(/grant\s+(select|all)[^;]*to\s+anon/i);
    expect(sql).not.toMatch(/using\s*\(\s*true\s*\)/i);
  });
});
