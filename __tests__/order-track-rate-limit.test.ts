import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ORDER_TRACK_RATE_LIMIT_MAX,
  ORDER_TRACK_RATE_LIMIT_MESSAGE,
  ORDER_TRACK_RATE_LIMIT_WINDOW_SECONDS,
  isOrderTrackRateLimited,
  resetOrderTrackRateLimitForTests,
  type DurableOrderTrackLimit,
} from "../lib/order-track-rate-limit";

const unavailable: DurableOrderTrackLimit = async () => "unavailable";

describe("public order tracking rate limit", () => {
  afterEach(() => {
    vi.useRealTimers();
    resetOrderTrackRateLimitForTests();
  });

  it("allows about 10 lookups in 10 minutes, then stops that IP", async () => {
    expect(ORDER_TRACK_RATE_LIMIT_MAX).toBe(10);
    expect(ORDER_TRACK_RATE_LIMIT_WINDOW_SECONDS).toBe(600);
    const ip = "203.0.113.10";
    for (let i = 0; i < ORDER_TRACK_RATE_LIMIT_MAX; i += 1) {
      expect(await isOrderTrackRateLimited(ip, unavailable)).toBe(false);
    }
    expect(await isOrderTrackRateLimited(ip, unavailable)).toBe(true);
    expect(await isOrderTrackRateLimited("203.0.113.11", unavailable)).toBe(false);
  });

  it("asks the shared store with a tracking bucket", async () => {
    const durable = vi.fn(async () => "allowed" as const);
    expect(await isOrderTrackRateLimited(" 203.0.113.12 ", durable)).toBe(false);
    expect(durable).toHaveBeenCalledWith("track-ip:203.0.113.12");
  });

  it("uses a friendly sentence when the lookup is limited", () => {
    expect(ORDER_TRACK_RATE_LIMIT_MESSAGE).toBe(
      "You've looked up a lot of orders. Please wait a few minutes and try again.",
    );
  });
});

describe("public order tracking rate limit migration", () => {
  const sql = readFileSync(
    resolve(__dirname, "../supabase/migrations/034_public_order_track_rate_limits.sql"),
    "utf8",
  );

  it("keeps the table off the public API and gives execute only to the service role", () => {
    expect(sql).toMatch(/enable row level security/i);
    expect(sql).toMatch(/force row level security/i);
    expect(sql).toMatch(/revoke all on table public\.order_track_rate_limits from public, anon, authenticated/i);
    expect(sql).toMatch(/grant all on table public\.order_track_rate_limits to service_role/i);
    expect(sql).toMatch(/using \(false\)/i);
    expect(sql).toMatch(
      /revoke all on function public\.consume_order_track_rate_limit\(text, integer, integer\)\s+from public, anon, authenticated/i,
    );
    expect(sql).toMatch(
      /grant execute on function public\.consume_order_track_rate_limit\(text, integer, integer\)\s+to service_role/i,
    );
    expect(sql).not.toMatch(/security definer/i);
  });
});
