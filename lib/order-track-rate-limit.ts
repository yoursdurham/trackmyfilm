import { createClient } from "@supabase/supabase-js";

export const ORDER_TRACK_RATE_LIMIT_WINDOW_SECONDS = 10 * 60;
export const ORDER_TRACK_RATE_LIMIT_MAX = 10;
export const ORDER_TRACK_RATE_LIMIT_MESSAGE =
  "You've looked up a lot of orders. Please wait a few minutes and try again.";

const MAX_BUCKET_LENGTH = 320;
const WINDOW_MS = ORDER_TRACK_RATE_LIMIT_WINDOW_SECONDS * 1000;

type MemoryEntry = {
  count: number;
  resetAt: number;
};

type DurableResult = "allowed" | "limited" | "unavailable";

export type DurableOrderTrackLimit = (ipBucket: string) => Promise<DurableResult>;

const memory = new Map<string, MemoryEntry>();
let loggedDurableFailure = false;

/** Clears the per-instance fallback. Tests only. */
export function resetOrderTrackRateLimitForTests() {
  memory.clear();
  loggedDurableFailure = false;
}

function ipBucket(ip: string) {
  const trimmed = ip.trim() || "unknown";
  return `track-ip:${trimmed}`.slice(0, MAX_BUCKET_LENGTH);
}

/** Returns true when this request is over the limit. */
function memoryLimited(bucket: string, now = Date.now()) {
  const existing = memory.get(bucket);
  if (!existing || existing.resetAt <= now) {
    memory.set(bucket, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  if (existing.count >= ORDER_TRACK_RATE_LIMIT_MAX) return true;
  existing.count += 1;
  memory.set(bucket, existing);
  return false;
}

function logDurableFailure(message: string) {
  if (loggedDurableFailure) return;
  loggedDurableFailure = true;
  console.error("[orders/track] Durable rate limit unavailable; counting on this instance only.", message);
}

async function consumeDurableBucket(bucket: string): Promise<DurableResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    logDurableFailure("Supabase service role is not configured");
    return "unavailable";
  }

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.rpc("consume_order_track_rate_limit", {
      p_ip_bucket: bucket,
      p_window_seconds: ORDER_TRACK_RATE_LIMIT_WINDOW_SECONDS,
      p_max: ORDER_TRACK_RATE_LIMIT_MAX,
    });
    if (error || typeof data !== "boolean") {
      logDurableFailure(error?.message ?? "rate limit did not return a boolean");
      return "unavailable";
    }
    return data ? "limited" : "allowed";
  } catch (error) {
    logDurableFailure(error instanceof Error ? error.message : "rate limit request failed");
    return "unavailable";
  }
}

/**
 * True when this public lookup is over the per-IP limit.
 * The shared database is the source of truth. If it is down or migration
 * 034 has not been run, this instance counts on its own so one process is still capped.
 */
export async function isOrderTrackRateLimited(
  ip: string,
  durable: DurableOrderTrackLimit = consumeDurableBucket,
): Promise<boolean> {
  const bucket = ipBucket(ip);
  const result = await durable(bucket);
  if (result === "unavailable") return memoryLimited(bucket);
  return result === "limited";
}
