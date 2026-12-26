import { describe, expect, it } from "vitest";
import { computeWrappedStats, orderInWrappedYear } from "@/lib/wrapped/stats";
import { wrappedSlides } from "@/lib/wrapped/slides";
import type { FilmOrder } from "@/lib/types";

function order(overrides: Partial<FilmOrder> = {}): FilmOrder {
  return {
    id: "order-1",
    order_number: "YM-1",
    customer_id: "cust-1",
    customer_name: "Jane Doe",
    customer_email: "jane@example.com",
    status: "Scans Sent",
    status_history: [],
    status_updated_at: "2026-04-27T15:00:00.000Z",
    film_type: "35mm",
    film_process: "Color",
    roll_count: 1,
    dropoff_date: "2026-04-27",
    dropoff_number: 1,
    created_at: "2026-04-27T15:00:00.000Z",
    ...overrides,
  };
}

describe("computeWrappedStats", () => {
  it("uses dropoff_date for the year and falls back to created_at", () => {
    expect(orderInWrappedYear(order({ dropoff_date: "2026-12-31" }))).toBe(true);
    expect(orderInWrappedYear(order({ dropoff_date: "2025-12-31" }))).toBe(false);
    expect(orderInWrappedYear(order({
      dropoff_date: "",
      created_at: "2026-01-01T04:30:00.000Z",
    }))).toBe(false);
    expect(orderInWrappedYear(order({
      dropoff_date: "",
      created_at: "2026-01-01T06:00:00.000Z",
    }))).toBe(true);
  });

  it("counts rolls, drop-offs, stocks, formats, color, and miles", () => {
    const stats = computeWrappedStats([
      order({
        id: "a",
        dropoff_date: "2026-04-27",
        roll_count: 3,
        roll_details: [
          { film_type: "35mm", film_process: "Color", film_stock: "Kodak Portra 160" },
          { film_type: "35mm", film_process: "Color", film_stock: "Pheonix 200 - Blue" },
          { film_type: "120", film_process: "Black & White", film_stock: "Kodak Portra 160", blank: true },
        ],
      }),
      order({
        id: "b",
        dropoff_date: "2026-08-14",
        roll_count: 2,
        film_type: "120",
        roll_details: [
          { film_type: "120", film_process: "Color", film_stock: "Kodak Portra 160" },
          { film_type: "120", film_process: "Black & White", film_stock: "Ilford HP5 Plus 400" },
        ],
      }),
      order({
        id: "old",
        dropoff_date: "2025-11-01",
        roll_count: 4,
        film_stock: "Kodak Gold 200",
      }),
    ], { firstName: "Jane" });

    expect(stats).toMatchObject({
      firstName: "Jane",
      rolls: 4,
      dropoffs: 2,
      firstDropoffDate: "2026-04-27",
      topStock: "Kodak Portra 160",
      topStockCount: 2,
      color: 3,
      blackAndWhite: 1,
      colorPercent: 75,
      mm35: 2,
      mm120: 2,
      miles: 64,
    });
    expect(stats?.stocks.map((row) => row.stock)).toContain("Phoenix 200 - Blue");
  });

  it("still reads well for a one-roll year and hides empty comparison slides", () => {
    const stats = computeWrappedStats([
      order({
        roll_count: 1,
        film_stock: "Disposable",
        roll_details: [
          { film_type: "35mm", film_process: "Color", film_stock: "Disposable" },
        ],
      }),
    ], { firstName: "Abby" });

    expect(stats?.rolls).toBe(1);
    expect(stats?.dropoffs).toBe(1);
    expect(stats?.miles).toBe(32);
    expect(wrappedSlides(stats!).map((slide) => slide.id)).toEqual([
      "intro",
      "rolls",
      "top-film",
      "color",
      "miles",
    ]);
  });

  it("skips an order whose rolls are all blank", () => {
    const stats = computeWrappedStats([
      order({
        roll_details: [
          { film_type: "35mm", film_process: "Color", film_stock: "Kodak Gold 200", blank: true },
        ],
      }),
    ]);
    expect(stats).toBeNull();
  });
});
