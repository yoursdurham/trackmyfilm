import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getOrders, getOrdersByCustomerEmail } from "@/lib/db";
import { emailsMatchExact, normalizeEmail } from "@/lib/validation";
import type { FilmOrder } from "@/lib/types";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";
import { computeWrappedStats, firstNameFrom, type WrappedStats } from "@/lib/wrapped/stats";

export class WrappedStorageError extends Error {
  missingMigration: boolean;
  constructor(message: string, missingMigration = false) {
    super(message);
    this.name = "WrappedStorageError";
    this.missingMigration = missingMigration;
  }
}

let client: SupabaseClient | null = null;

function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new WrappedStorageError("Supabase env vars not configured");
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

function missingWrappedTable(error: { message?: string; code?: string } | null): boolean {
  const message = error?.message ?? "";
  return error?.code === "42P01" || /wrapped_sends/i.test(message);
}

export async function loadWrappedStatsForEmail(
  email: string,
  year = WRAPPED_YEAR,
): Promise<WrappedStats | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const orders = await getOrdersByCustomerEmail(normalized);
  let firstName = firstNameFrom(orders[0]?.customer_name);
  try {
    const { data } = await db()
      .from("customers")
      .select("first_name, email")
      .ilike("email", normalized);
    const match = ((data ?? []) as { first_name?: string | null; email?: string | null }[])
      .find((row) => emailsMatchExact(row.email, normalized));
    if (match?.first_name?.trim()) firstName = match.first_name.trim();
  } catch {
    // Customer lookup is optional. Order names still work.
  }
  return computeWrappedStats(orders, { year, firstName });
}

export async function loadAllOrdersForWrapped(): Promise<FilmOrder[]> {
  return getOrders("asc");
}

export async function loadMarketingStatuses(): Promise<{ email: string; status: string }[]> {
  const { data, error } = await db()
    .from("marketing_subscriptions")
    .select("email, status");
  if (error) throw new WrappedStorageError(error.message);
  return (data ?? []) as { email: string; status: string }[];
}

export async function loadWrappedSends(year = WRAPPED_YEAR): Promise<string[]> {
  const { data, error } = await db()
    .from("wrapped_sends")
    .select("email")
    .eq("year", year);
  if (error) {
    if (missingWrappedTable(error)) {
      throw new WrappedStorageError(
        "Run supabase/migrations/039_wrapped_sends.sql before sending.",
        true,
      );
    }
    throw new WrappedStorageError(error.message);
  }
  return ((data ?? []) as { email: string }[]).map((row) => row.email);
}

export async function recordWrappedSend(input: {
  year?: number;
  email: string;
  resendId: string | null;
}): Promise<"inserted" | "duplicate"> {
  const email = normalizeEmail(input.email);
  const { error } = await db().from("wrapped_sends").insert({
    year: input.year ?? WRAPPED_YEAR,
    email,
    resend_id: input.resendId,
  });
  if (!error) return "inserted";
  if (error.code === "23505") return "duplicate";
  if (missingWrappedTable(error)) {
    throw new WrappedStorageError(
      "Run supabase/migrations/039_wrapped_sends.sql before sending.",
      true,
    );
  }
  throw new WrappedStorageError(error.message);
}
