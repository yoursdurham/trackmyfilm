import { describe, expect, it } from "vitest";
import {
  assertWrappedTestRecipient,
  nextSendBatch,
  planWrappedSend,
} from "@/lib/wrapped/send-plan";
import type { FilmOrder } from "@/lib/types";

function order(email: string, overrides: Partial<FilmOrder> = {}): FilmOrder {
  return {
    id: `${email}-1`,
    order_number: "YM-1",
    customer_id: "cust-1",
    customer_name: "Jane Doe",
    customer_email: email,
    status: "Scans Sent",
    status_history: [],
    status_updated_at: "2026-04-27T15:00:00.000Z",
    film_type: "35mm",
    film_process: "Color",
    film_stock: "Kodak Gold 200",
    roll_count: 1,
    dropoff_date: "2026-04-27",
    dropoff_number: 1,
    created_at: "2026-04-27T15:00:00.000Z",
    ...overrides,
  };
}

describe("wrapped send planning", () => {
  it("skips unsubscribed, suppressed, and already-sent addresses", () => {
    const plan = planWrappedSend({
      orders: [
        order("keep@example.com"),
        order("gone@example.com"),
        order("bounce@example.com"),
        order("done@example.com"),
        order("Keep@Example.com", { id: "keep-2", dropoff_date: "2026-05-01" }),
      ],
      subscriptions: [
        { email: "gone@example.com", status: "unsubscribed" },
        { email: "bounce@example.com", status: "suppressed" },
      ],
      alreadySent: ["done@example.com"],
    });

    expect(plan.eligible.map((row) => row.email)).toEqual(["keep@example.com"]);
    expect(plan.eligible[0]?.dropoffs).toBe(2);
    expect(plan.skipped).toEqual(expect.arrayContaining([
      { email: "bounce@example.com", reason: "suppressed" },
      { email: "done@example.com", reason: "already-sent" },
      { email: "gone@example.com", reason: "unsubscribed" },
    ]));
  });

  it("never plans more than the batch limit", () => {
    const eligible = Array.from({ length: 120 }, (_, i) => ({
      email: `c${i}@example.com`,
      firstName: "C",
      rolls: 1,
      dropoffs: 1,
      topStock: "Kodak Gold 200",
      colorPercent: 100,
      miles: 32,
    }));
    expect(nextSendBatch(eligible, 95)).toHaveLength(95);
    expect(nextSendBatch(eligible, 200)).toHaveLength(95);
  });

  it("only allows a test send to the shop inbox", () => {
    expect(assertWrappedTestRecipient("hello@yoursdurham.com")).toBe("hello@yoursdurham.com");
    expect(assertWrappedTestRecipient("customer@example.com")).toEqual({
      error: "A Wrapped test can only go to hello@yoursdurham.com.",
    });
  });
});
