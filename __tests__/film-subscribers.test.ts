import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  activeFrequencyCounts,
  activePlanCounts,
  addCalendarMonths,
  describeActiveSubscribers,
  describeOrderPlacement,
  describeShipment,
  describeShipmentFilms,
  filmsSentTally,
  frequencyLabel,
  freePrintMonthTaken,
  freePrintsThisMonth,
  nextOrderExpected,
  nextOrderExpectedLabel,
  parseOrderDraft,
  parsePerkDraft,
  parseShipmentDraft,
  parseSubscriberDraft,
  perkHistory,
  shipmentsForOrder,
  shipmentsWithoutListedOrder,
  shopMonthKey,
  sortOrdersNewestFirst,
  sortSubscribers,
  type SubscriberPerkUse,
  type SubscriptionPlan,
  type SubscriberStatus,
  type BillingFrequency,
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
  it("counts active subscribers by plan and frequency and skips paused or canceled", () => {
    const rows: Array<{
      plan: SubscriptionPlan;
      frequency: BillingFrequency;
      status: SubscriberStatus;
      name: string;
    }> = [
      { plan: "35mm", frequency: "monthly", status: "active", name: "Jordan" },
      { plan: "120", frequency: "quarterly", status: "paused", name: "Sam" },
      { plan: "polaroid", frequency: "quarterly", status: "active", name: "Ava" },
      { plan: "polaroid", frequency: "monthly", status: "canceled", name: "Ren" },
      { plan: "35mm", frequency: "monthly", status: "active", name: "Blair" },
    ];
    expect(activePlanCounts(rows)).toEqual({ "35mm": 2, "120": 0, polaroid: 1 });
    expect(activeFrequencyCounts(rows)).toEqual({ monthly: 2, quarterly: 1 });
    expect(describeActiveSubscribers(activePlanCounts(rows), activeFrequencyCounts(rows))).toBe(
      "Yours, has 3 active film subscribers: 2 on 35mm film, none on 120 film, and 1 on Polaroid. 2 pay monthly, and 1 pays every 3 months.",
    );
    expect(describeActiveSubscribers(
      { "35mm": 0, "120": 0, polaroid: 0 },
      { monthly: 0, quarterly: 0 },
    )).toBe("Yours, has no active film subscribers right now.");
    expect(frequencyLabel("monthly")).toBe("Monthly");
    expect(frequencyLabel("quarterly")).toBe("Every 3 months");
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
        frequency: "monthly",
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

  it("keeps a quarterly plan and rejects an unknown billing frequency", () => {
    const quarterly = parseSubscriberDraft({
      name: "Ava",
      email: "ava@example.com",
      plan: "polaroid",
      frequency: "quarterly",
      start_date: "2026-04-02",
    });
    expect(quarterly.ok).toBe(true);
    if (quarterly.ok) expect(quarterly.value.frequency).toBe("quarterly");

    const weekly = parseSubscriberDraft({
      name: "Ava",
      email: "ava@example.com",
      plan: "polaroid",
      frequency: "weekly",
      start_date: "2026-04-02",
    });
    expect(weekly.ok).toBe(false);
  });
});

describe("orders, shipments, and film tallies", () => {
  it("adds calendar months without shifting the stored day across a time zone", () => {
    expect(addCalendarMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addCalendarMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addCalendarMonths("2026-01-31", 3)).toBe("2026-04-30");
    expect(addCalendarMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addCalendarMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addCalendarMonths("2026-02-31", 1)).toBeNull();
  });

  it("expects the next order from the latest placed day, one month or three", () => {
    const orders = [
      { placed_on: "2026-10-02" },
      { placed_on: "2026-12-01" },
      { placed_on: "2026-02-31" },
    ];
    expect(nextOrderExpected(orders, "monthly")).toBe("2027-01-01");
    expect(nextOrderExpected([{ placed_on: "2026-10-02" }], "quarterly")).toBe("2027-01-02");
    expect(nextOrderExpected([], "monthly")).toBeNull();
    expect(nextOrderExpectedLabel([{ placed_on: "2026-01-31" }], "monthly")).toBe(
      "Next order expected Feb 28, 2026",
    );
    expect(nextOrderExpectedLabel([], "quarterly")).toBe(
      "Log an order to see when the next one is expected.",
    );
  });

  it("formats an order from its calendar day, amount, and reference", () => {
    expect(describeOrderPlacement({
      placed_on: "2026-03-01",
      amount: "36.00",
      reference: "SQ-10482",
    })).toBe("Placed Mar 1, 2026 · $36.00 · SQ-10482");
    expect(describeOrderPlacement({
      placed_on: "2026-12-01",
      amount: null,
      reference: null,
    })).toBe("Placed Dec 1, 2026");
  });

  it("lists shipment films and totals the rolls", () => {
    expect(describeShipmentFilms([
      { film_name: "Kodak Gold 200", quantity: 2 },
      { film_name: "Ilford HP5 Plus 400", quantity: 1 },
    ])).toBe("Kodak Gold 200 x2, Ilford HP5 Plus 400 x1");

    expect(describeShipment({
      shipped_on: "2026-12-03",
      tracking_number: "1Z999",
      items: [
        { film_name: "Kodak Gold 200", quantity: 2 },
        { film_name: "Ilford HP5 Plus 400", quantity: 1, format: "35mm" },
      ],
    })).toBe("Dec 3, 2026 · Kodak Gold 200 x2, Ilford HP5 Plus 400 (35mm) x1 · 3 rolls · tracking 1Z999");
  });

  it("tallies rolls by film name across shipments, ignoring repeats of casing", () => {
    const tally = filmsSentTally([
      {
        items: [
          { film_name: "Kodak Gold 200", quantity: 2 },
          { film_name: "Ilford HP5 Plus 400", quantity: 1 },
        ],
      },
      {
        items: [
          { film_name: "kodak gold 200", quantity: 2 },
          { film_name: "Polaroid 600 Color", quantity: 1 },
        ],
      },
    ]);
    expect(tally).toEqual([
      { film_name: "Kodak Gold 200", rolls: 4 },
      { film_name: "Ilford HP5 Plus 400", rolls: 1 },
      { film_name: "Polaroid 600 Color", rolls: 1 },
    ]);
  });

  it("keeps linked films on their order and leaves the rest on their own, newest first", () => {
    const shipments = [
      { id: "old", order_id: "order-1", shipped_on: "2026-10-06", created_at: "2026-10-06T00:00:00Z" },
      { id: "loose-new", order_id: null, shipped_on: "2026-11-18", created_at: "2026-11-18T00:00:00Z" },
      { id: "new", order_id: "order-1", shipped_on: "2026-12-03", created_at: "2026-12-03T00:00:00Z" },
      { id: "loose-old", order_id: null, shipped_on: "2026-09-01", created_at: "2026-09-01T00:00:00Z" },
    ];
    expect(shipmentsForOrder(shipments, "order-1").map((shipment) => shipment.id)).toEqual(["new", "old"]);
    expect(shipmentsWithoutListedOrder(shipments, new Set(["order-1"])).map((shipment) => shipment.id)).toEqual([
      "loose-new",
      "loose-old",
    ]);
    expect(sortOrdersNewestFirst([
      { id: "a", placed_on: "2026-10-02", created_at: "2026-10-02T00:00:00Z" },
      { id: "b", placed_on: "2026-12-01", created_at: "2026-12-01T00:00:00Z" },
    ]).map((order) => order.id)).toEqual(["b", "a"]);
  });

  it("validates an order amount and the day it was placed", () => {
    expect(parseOrderDraft({
      placed_on: "2026-12-01",
      amount: "$1,200.50",
      reference: " Square 8821 ",
      notes: "",
    })).toEqual({
      ok: true,
      value: {
        placed_on: "2026-12-01",
        amount: "1200.50",
        reference: "Square 8821",
        notes: null,
      },
    });
    expect(parseOrderDraft({ placed_on: "2026-02-31", amount: "10" }).ok).toBe(false);
    expect(parseOrderDraft({ placed_on: "2026-12-01", amount: "-4" }).ok).toBe(false);
    expect(parseOrderDraft({ placed_on: "2026-12-01", amount: "10.555" }).ok).toBe(false);
  });

  it("requires at least one film and a real quantity on a shipment", () => {
    expect(parseShipmentDraft({
      shipped_on: "2026-12-03",
      tracking_number: " 1Z999 ",
      order_id: "",
      items: [
        { film_name: "", format: "", quantity: "1" },
        { film_name: " Kodak Gold 200 ", format: "35mm", quantity: "2" },
      ],
    })).toEqual({
      ok: true,
      value: {
        shipped_on: "2026-12-03",
        tracking_number: "1Z999",
        notes: null,
        order_id: null,
        items: [{ film_name: "Kodak Gold 200", format: "35mm", quantity: 2 }],
      },
    });
    expect(parseShipmentDraft({
      shipped_on: "2026-12-03",
      items: [{ film_name: "", quantity: 1 }],
    }).ok).toBe(false);
    expect(parseShipmentDraft({
      shipped_on: "2026-12-03",
      items: [{ film_name: "Kodak Gold 200", quantity: 0 }],
    }).ok).toBe(false);
    expect(parseShipmentDraft({
      shipped_on: "2026-02-31",
      items: [{ film_name: "Kodak Gold 200", quantity: 1 }],
    }).ok).toBe(false);
    expect(parseShipmentDraft({
      shipped_on: "2026-12-03",
      order_id: "not-an-order",
      items: [{ film_name: "Kodak Gold 200", quantity: 1 }],
    }).ok).toBe(false);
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

  it("adds frequency, orders, and shipments without opening them to the API", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "supabase/migrations/037_subscriber_frequency_and_shipments.sql"),
      "utf8",
    );
    expect(sql).toContain("frequency text not null default 'monthly'");
    expect(sql).toContain("check (frequency in ('monthly', 'quarterly'))");
    expect(sql).toContain("create table if not exists public.subscriber_orders");
    expect(sql).toContain("create table if not exists public.subscriber_shipments");
    expect(sql).toContain("create table if not exists public.subscriber_shipment_items");
    expect(sql).toContain("order_id uuid");
    expect(sql).toContain("on delete set null");
    expect(sql).toContain("on delete cascade");
    expect(sql).toContain("check (quantity > 0)");
    expect(sql).toContain("force row level security");
    expect(sql).toContain("revoke all on table public.subscriber_orders from public, anon, authenticated");
    expect(sql).toContain("revoke all on table public.subscriber_shipments from public, anon, authenticated");
    expect(sql).toContain("revoke all on table public.subscriber_shipment_items from public, anon, authenticated");
    expect(sql).toContain("grant all on table public.subscriber_orders to service_role");
    expect(sql).toContain("grant all on table public.subscriber_shipments to service_role");
    expect(sql).toContain("grant all on table public.subscriber_shipment_items to service_role");
    expect(sql).toContain("using (false)");
    expect(sql).toContain("with check (false)");
    expect(sql).not.toMatch(/grant\s+(select|all)[^;]*to\s+anon/i);
    expect(sql).not.toMatch(/using\s*\(\s*true\s*\)/i);
  });
});
