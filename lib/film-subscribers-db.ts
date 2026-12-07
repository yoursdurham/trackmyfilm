/**
 * Staff-only film subscribers. Uses the service role, which bypasses RLS.
 * The tables stay closed to anon and authenticated.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getCustomerByEmail, getOrderByNumber } from "@/lib/db";
import {
  type FilmSubscriber,
  type PerkCode,
  type PerkDraft,
  type SubscriberDraft,
  type SubscriberPerkUse,
  type SubscriberStatus,
  type SubscriptionPlan,
  freePrintMonthTaken,
  isPerkCode,
  isSubscriberStatus,
  isSubscriptionPlan,
  sortSubscribers,
} from "@/lib/film-subscribers";
import { parseDateOnly } from "@/lib/dropoff-date";

const MIGRATION_MESSAGE =
  "Subscriber tables are not in the database yet. Run supabase/migrations/036_film_subscribers.sql in the Supabase SQL editor.";

const SUBSCRIBER_SELECT = `
  id, customer_id, name, email, plan, status, start_date,
  squarespace_order_number, notes, created_at, updated_at,
  subscriber_perk_uses (
    id, subscriber_id, perk_code, used_on, film_order_id, order_number, notes, created_at
  )
`;

export class SubscriberStorageError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "SubscriberStorageError";
    this.status = status;
  }
}

type DbError = { message?: string; code?: string };

type PerkRow = {
  id: string;
  subscriber_id: string;
  perk_code: string;
  used_on: string;
  film_order_id: string | null;
  order_number: string | null;
  notes: string | null;
  created_at?: string;
};

type SubscriberRow = {
  id: string;
  customer_id: string | null;
  name: string;
  email: string;
  plan: string;
  status: string;
  start_date: string;
  squarespace_order_number: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  subscriber_perk_uses?: PerkRow[] | null;
};

let client: SupabaseClient | null = null;

function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new SubscriberStorageError("Supabase is not configured on the server.", 500);
  }
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

function raise(error: DbError, action: string): never {
  const message = error.message ?? "Unknown database error";
  console.error(`[subscribers] ${action}`, message);
  if (isMissingTable(error)) {
    throw new SubscriberStorageError(MIGRATION_MESSAGE, 503);
  }
  if (error.code === "22P02") {
    throw new SubscriberStorageError("We couldn’t find that subscriber.", 404);
  }
  if (error.code === "23505") {
    throw new SubscriberStorageError(
      "Free prints are already logged for that month. Remove the earlier log if it was a mistake.",
      409,
    );
  }
  if (error.code === "23503") {
    throw new SubscriberStorageError("That customer or film order is no longer on file.", 400);
  }
  if (error.code === "23514") {
    throw new SubscriberStorageError("That subscriber or perk could not be saved.", 400);
  }
  throw new SubscriberStorageError("Something went wrong. Please try again.", 500);
}

function isMissingTable(error: DbError): boolean {
  const message = error.message ?? "";
  return error.code === "42P01"
    || error.code === "PGRST205"
    || (/film_subscribers|subscriber_perk_uses/i.test(message)
      && /does not exist|schema cache|could not find/i.test(message));
}

function mapPerk(row: PerkRow): SubscriberPerkUse | null {
  if (!isPerkCode(row.perk_code)) return null;
  const usedOn = parseDateOnly(row.used_on);
  if (!usedOn) return null;
  return {
    id: row.id,
    subscriber_id: row.subscriber_id,
    perk_code: row.perk_code,
    used_on: usedOn,
    film_order_id: row.film_order_id,
    order_number: row.order_number,
    notes: row.notes,
    created_at: row.created_at,
  };
}

function mapSubscriber(row: SubscriberRow): FilmSubscriber {
  if (!isSubscriptionPlan(row.plan) || !isSubscriberStatus(row.status)) {
    throw new SubscriberStorageError("A subscriber row has a plan or status this page does not recognize.", 500);
  }
  const startDate = parseDateOnly(row.start_date);
  if (!startDate) {
    throw new SubscriberStorageError("A subscriber row is missing its start date.", 500);
  }
  const plan: SubscriptionPlan = row.plan;
  const status: SubscriberStatus = row.status;
  return {
    id: row.id,
    customer_id: row.customer_id,
    name: row.name,
    email: row.email,
    plan,
    status,
    start_date: startDate,
    squarespace_order_number: row.squarespace_order_number,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    perk_uses: (row.subscriber_perk_uses ?? []).flatMap((perk) => {
      const mapped = mapPerk(perk);
      return mapped ? [mapped] : [];
    }),
  };
}

async function readSubscriber(id: string): Promise<FilmSubscriber | null> {
  const { data, error } = await supabase()
    .from("film_subscribers")
    .select(SUBSCRIBER_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) raise(error, "read");
  return data ? mapSubscriber(data as SubscriberRow) : null;
}

export async function listFilmSubscribers(): Promise<FilmSubscriber[]> {
  const { data, error } = await supabase()
    .from("film_subscribers")
    .select(SUBSCRIBER_SELECT);
  if (error) raise(error, "list");
  return sortSubscribers(((data ?? []) as SubscriberRow[]).map(mapSubscriber));
}

export async function createFilmSubscriber(draft: SubscriberDraft): Promise<FilmSubscriber> {
  const customer = await getCustomerByEmail(draft.email);
  const { data, error } = await supabase()
    .from("film_subscribers")
    .insert({
      name: draft.name,
      email: draft.email,
      plan: draft.plan,
      status: draft.status,
      start_date: draft.start_date,
      squarespace_order_number: draft.squarespace_order_number,
      notes: draft.notes,
      customer_id: customer?.id ?? null,
    })
    .select(SUBSCRIBER_SELECT)
    .single();
  if (error) raise(error, "create");
  return mapSubscriber(data as SubscriberRow);
}

export async function updateFilmSubscriber(id: string, draft: SubscriberDraft): Promise<FilmSubscriber> {
  const customer = await getCustomerByEmail(draft.email);
  const { data, error } = await supabase()
    .from("film_subscribers")
    .update({
      name: draft.name,
      email: draft.email,
      plan: draft.plan,
      status: draft.status,
      start_date: draft.start_date,
      squarespace_order_number: draft.squarespace_order_number,
      notes: draft.notes,
      customer_id: customer?.id ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(SUBSCRIBER_SELECT)
    .maybeSingle();
  if (error) raise(error, "update");
  if (!data) throw new SubscriberStorageError("We couldn’t find that subscriber.", 404);
  return mapSubscriber(data as SubscriberRow);
}

export async function logSubscriberPerk(subscriberId: string, draft: PerkDraft): Promise<FilmSubscriber> {
  const existing = await readSubscriber(subscriberId);
  if (!existing) throw new SubscriberStorageError("We couldn’t find that subscriber.", 404);

  if (draft.perk_code === "SUBFREEPRINTS" && freePrintMonthTaken(existing.perk_uses, draft.used_on)) {
    throw new SubscriberStorageError(
      "Free prints are already logged for that month. Remove the earlier log if it was a mistake.",
      409,
    );
  }

  let filmOrderId: string | null = null;
  let orderNumber = draft.order_number;
  if (draft.order_number) {
    const order = await getOrderByNumber(draft.order_number);
    if (order) {
      filmOrderId = order.id;
      orderNumber = order.order_number;
    }
  }

  const { error } = await supabase()
    .from("subscriber_perk_uses")
    .insert({
      subscriber_id: subscriberId,
      perk_code: draft.perk_code satisfies PerkCode,
      used_on: draft.used_on,
      film_order_id: filmOrderId,
      order_number: orderNumber,
      notes: draft.notes,
    });
  if (error) raise(error, "log perk");

  const refreshed = await readSubscriber(subscriberId);
  if (!refreshed) throw new SubscriberStorageError("We couldn’t find that subscriber.", 404);
  return refreshed;
}

export async function deleteSubscriberPerk(subscriberId: string, perkId: string): Promise<void> {
  const { data, error } = await supabase()
    .from("subscriber_perk_uses")
    .delete()
    .eq("id", perkId)
    .eq("subscriber_id", subscriberId)
    .select("id")
    .maybeSingle();
  if (error) raise(error, "delete perk");
  if (!data) throw new SubscriberStorageError("That perk log is already gone.", 404);
}
