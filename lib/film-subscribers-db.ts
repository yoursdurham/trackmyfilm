/**
 * Staff-only film subscribers. Uses the service role, which bypasses RLS.
 * The tables stay closed to anon and authenticated.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getCustomerByEmail, getOrderByNumber } from "@/lib/db";
import {
  type BillingFrequency,
  type FilmSubscriber,
  type OrderDraft,
  type PerkCode,
  type PerkDraft,
  type ShipmentDraft,
  type ShipmentItemDraft,
  type SubscriberDraft,
  type SubscriberOrder,
  type SubscriberPerkUse,
  type SubscriberShipment,
  type SubscriberShipmentItem,
  type SubscriberStatus,
  type SubscriptionPlan,
  freePrintMonthTaken,
  isBillingFrequency,
  isPerkCode,
  isSubscriberStatus,
  isSubscriptionPlan,
  parseMoney,
  sortOrdersNewestFirst,
  sortShipmentItems,
  sortShipmentsNewestFirst,
  sortSubscribers,
} from "@/lib/film-subscribers";
import { parseDateOnly } from "@/lib/dropoff-date";

const MIGRATION_MESSAGE =
  "Subscriber tables are not up to date. Run supabase/migrations/036_film_subscribers.sql, supabase/migrations/037_subscriber_frequency_and_shipments.sql, and supabase/migrations/038_subscriber_emails.sql in the Supabase SQL editor.";

const SUBSCRIBER_SELECT = `
  id, customer_id, name, email, plan, frequency, status, start_date,
  squarespace_order_number, notes, created_at, updated_at,
  subscriber_perk_uses (
    id, subscriber_id, perk_code, used_on, film_order_id, order_number, notes, created_at
  ),
  subscriber_orders (
    id, subscriber_id, placed_on, amount, reference, notes, created_at
  ),
  subscriber_shipments (
    id, subscriber_id, order_id, shipped_on, tracking_number, notes, created_at,
    subscriber_shipment_items (
      id, shipment_id, film_name, format, quantity
    )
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

type OrderRow = {
  id: string;
  subscriber_id: string;
  placed_on: string;
  amount: string | number | null;
  reference: string | null;
  notes: string | null;
  created_at?: string;
};

type ShipmentItemRow = {
  id: string;
  shipment_id: string;
  film_name: string;
  format: string | null;
  quantity: number | string;
};

type ShipmentRow = {
  id: string;
  subscriber_id: string;
  order_id: string | null;
  shipped_on: string;
  tracking_number: string | null;
  notes: string | null;
  created_at?: string;
  subscriber_shipment_items?: ShipmentItemRow[] | null;
};

type SubscriberRow = {
  id: string;
  customer_id: string | null;
  name: string;
  email: string;
  plan: string;
  frequency: string;
  status: string;
  start_date: string;
  squarespace_order_number: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  subscriber_perk_uses?: PerkRow[] | null;
  subscriber_orders?: OrderRow[] | null;
  subscriber_shipments?: ShipmentRow[] | null;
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
    throw new SubscriberStorageError("That could not be saved. Check the plan, frequency, dates, and quantities.", 400);
  }
  throw new SubscriberStorageError("Something went wrong. Please try again.", 500);
}

function isMissingTable(error: DbError): boolean {
  const message = error.message ?? "";
  const mentionsSchema = /film_subscribers|subscriber_perk_uses|subscriber_orders|subscriber_shipments|subscriber_shipment_items|subscriber_emails|\bfrequency\b/i.test(message);
  return error.code === "42P01"
    || error.code === "PGRST205"
    || (error.code === "PGRST204" && mentionsSchema)
    || (mentionsSchema && /does not exist|schema cache|could not find/i.test(message));
}

/** null when migration 038 has not been applied yet, so the rest of the page still loads. */
async function latestCodesEmailSentAt(): Promise<Map<string, string> | null> {
  const { data, error } = await supabase()
    .from("subscriber_emails")
    .select("subscriber_id, sent_at")
    .eq("template", "subscriber_codes")
    .eq("status", "sent")
    .order("sent_at", { ascending: false });
  if (error) {
    if (isMissingTable(error)) return null;
    raise(error, "list codes emails");
  }
  const sent = new Map<string, string>();
  for (const row of (data ?? []) as { subscriber_id: string; sent_at: string }[]) {
    if (row.sent_at && !sent.has(row.subscriber_id)) sent.set(row.subscriber_id, row.sent_at);
  }
  return sent;
}

async function codesEmailSentAt(subscriberId: string): Promise<string | null> {
  const { data, error } = await supabase()
    .from("subscriber_emails")
    .select("sent_at")
    .eq("subscriber_id", subscriberId)
    .eq("template", "subscriber_codes")
    .eq("status", "sent")
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    if (isMissingTable(error)) return null;
    raise(error, "codes email");
  }
  return (data as { sent_at?: string } | null)?.sent_at ?? null;
}

export type SubscriberEmailLog = {
  subscriberId: string;
  template: "subscriber_codes";
  toEmail: string;
  resendId: string | null;
  status: "sent" | "failed";
  error: string | null;
};

export async function recordSubscriberEmail(entry: SubscriberEmailLog): Promise<{ id: string; sent_at: string }> {
  const errorText = entry.error?.trim() ? entry.error.trim().slice(0, 500) : null;
  const { data, error } = await supabase()
    .from("subscriber_emails")
    .insert({
      subscriber_id: entry.subscriberId,
      template: entry.template,
      to_email: entry.toEmail,
      resend_id: entry.resendId,
      status: entry.status,
      error: entry.status === "failed" ? (errorText || "The codes email could not be sent.") : null,
    })
    .select("id, sent_at")
    .single();
  if (error) raise(error, "log codes email");
  const row = data as { id: string; sent_at: string };
  return { id: row.id, sent_at: row.sent_at };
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

function mapAmount(value: string | number | null | undefined): string | null {
  if (value == null || value === "") return null;
  const parsed = parseMoney(typeof value === "number" ? value.toFixed(2) : String(value));
  return parsed.ok ? parsed.value : null;
}

function mapQuantity(value: number | string): number | null {
  const quantity = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(quantity) || quantity <= 0) return null;
  return quantity;
}

function mapOrder(row: OrderRow): SubscriberOrder | null {
  const placedOn = parseDateOnly(row.placed_on);
  if (!placedOn) return null;
  return {
    id: row.id,
    subscriber_id: row.subscriber_id,
    placed_on: placedOn,
    amount: mapAmount(row.amount),
    reference: row.reference,
    notes: row.notes,
    created_at: row.created_at,
  };
}

function mapShipmentItem(row: ShipmentItemRow): SubscriberShipmentItem | null {
  const quantity = mapQuantity(row.quantity);
  const filmName = row.film_name?.trim();
  if (!filmName || quantity == null) return null;
  return {
    id: row.id,
    shipment_id: row.shipment_id,
    film_name: filmName,
    format: row.format?.trim() || null,
    quantity,
  };
}

function mapShipment(row: ShipmentRow): SubscriberShipment | null {
  const shippedOn = parseDateOnly(row.shipped_on);
  if (!shippedOn) return null;
  return {
    id: row.id,
    subscriber_id: row.subscriber_id,
    order_id: row.order_id,
    shipped_on: shippedOn,
    tracking_number: row.tracking_number,
    notes: row.notes,
    created_at: row.created_at,
    items: sortShipmentItems((row.subscriber_shipment_items ?? []).flatMap((item) => {
      const mapped = mapShipmentItem(item);
      return mapped ? [mapped] : [];
    })),
  };
}

function mapSubscriber(row: SubscriberRow): FilmSubscriber {
  if (!isSubscriptionPlan(row.plan) || !isSubscriberStatus(row.status) || !isBillingFrequency(row.frequency)) {
    throw new SubscriberStorageError("A subscriber row has a plan, frequency, or status this page does not recognize.", 500);
  }
  const startDate = parseDateOnly(row.start_date);
  if (!startDate) {
    throw new SubscriberStorageError("A subscriber row is missing its start date.", 500);
  }
  const plan: SubscriptionPlan = row.plan;
  const status: SubscriberStatus = row.status;
  const frequency: BillingFrequency = row.frequency;
  const orders = sortOrdersNewestFirst((row.subscriber_orders ?? []).flatMap((order) => {
    const mapped = mapOrder(order);
    return mapped ? [mapped] : [];
  }));
  const shipments = sortShipmentsNewestFirst((row.subscriber_shipments ?? []).flatMap((shipment) => {
    const mapped = mapShipment(shipment);
    return mapped ? [mapped] : [];
  }));
  return {
    id: row.id,
    customer_id: row.customer_id,
    name: row.name,
    email: row.email,
    plan,
    frequency,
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
    orders,
    shipments,
  };
}

async function readSubscriber(id: string): Promise<FilmSubscriber | null> {
  const { data, error } = await supabase()
    .from("film_subscribers")
    .select(SUBSCRIBER_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) raise(error, "read");
  if (!data) return null;
  const subscriber = mapSubscriber(data as SubscriberRow);
  subscriber.codes_email_sent_at = await codesEmailSentAt(id);
  return subscriber;
}

export async function listFilmSubscribers(): Promise<FilmSubscriber[]> {
  const { data, error } = await supabase()
    .from("film_subscribers")
    .select(SUBSCRIBER_SELECT);
  if (error) raise(error, "list");
  const subscribers = sortSubscribers(((data ?? []) as SubscriberRow[]).map(mapSubscriber));
  const sent = await latestCodesEmailSentAt();
  if (!sent) return subscribers;
  return subscribers.map((subscriber) => ({
    ...subscriber,
    codes_email_sent_at: sent.get(subscriber.id) ?? null,
  }));
}

export async function getFilmSubscriber(id: string): Promise<FilmSubscriber> {
  return requireSubscriber(id);
}

export async function createFilmSubscriber(draft: SubscriberDraft): Promise<FilmSubscriber> {
  const customer = await getCustomerByEmail(draft.email);
  const { data, error } = await supabase()
    .from("film_subscribers")
    .insert({
      name: draft.name,
      email: draft.email,
      plan: draft.plan,
      frequency: draft.frequency,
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
      frequency: draft.frequency,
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

async function requireSubscriber(id: string): Promise<FilmSubscriber> {
  const subscriber = await readSubscriber(id);
  if (!subscriber) throw new SubscriberStorageError("We couldn’t find that subscriber.", 404);
  return subscriber;
}

function assertOrderOnSubscriber(subscriber: FilmSubscriber, orderId: string | null) {
  if (!orderId) return;
  if (!subscriber.orders.some((order) => order.id === orderId)) {
    throw new SubscriberStorageError("That order isn’t on this subscriber.", 400);
  }
}

export async function createSubscriberOrder(subscriberId: string, draft: OrderDraft): Promise<FilmSubscriber> {
  await requireSubscriber(subscriberId);
  const { error } = await supabase()
    .from("subscriber_orders")
    .insert({
      subscriber_id: subscriberId,
      placed_on: draft.placed_on,
      amount: draft.amount,
      reference: draft.reference,
      notes: draft.notes,
    });
  if (error) raise(error, "create order");
  return requireSubscriber(subscriberId);
}

export async function updateSubscriberOrder(
  subscriberId: string,
  orderId: string,
  draft: OrderDraft,
): Promise<FilmSubscriber> {
  const { data, error } = await supabase()
    .from("subscriber_orders")
    .update({
      placed_on: draft.placed_on,
      amount: draft.amount,
      reference: draft.reference,
      notes: draft.notes,
    })
    .eq("id", orderId)
    .eq("subscriber_id", subscriberId)
    .select("id")
    .maybeSingle();
  if (error) raise(error, "update order");
  if (!data) throw new SubscriberStorageError("We couldn’t find that order.", 404);
  return requireSubscriber(subscriberId);
}

export async function deleteSubscriberOrder(subscriberId: string, orderId: string): Promise<void> {
  const { data, error } = await supabase()
    .from("subscriber_orders")
    .delete()
    .eq("id", orderId)
    .eq("subscriber_id", subscriberId)
    .select("id")
    .maybeSingle();
  if (error) raise(error, "delete order");
  if (!data) throw new SubscriberStorageError("That order is already gone.", 404);
}

async function replaceShipmentItems(shipmentId: string, items: ShipmentItemDraft[]) {
  const { data: existing, error: existingError } = await supabase()
    .from("subscriber_shipment_items")
    .select("id")
    .eq("shipment_id", shipmentId);
  if (existingError) raise(existingError, "read shipment items");
  const oldIds = ((existing ?? []) as Array<{ id: string }>).map((row) => row.id);

  const { error } = await supabase()
    .from("subscriber_shipment_items")
    .insert(items.map((item) => ({
      shipment_id: shipmentId,
      film_name: item.film_name,
      format: item.format,
      quantity: item.quantity,
    })));
  if (error) raise(error, "save shipment items");

  if (oldIds.length > 0) {
    const { error: deleteError } = await supabase()
      .from("subscriber_shipment_items")
      .delete()
      .in("id", oldIds);
    if (deleteError) raise(deleteError, "replace shipment items");
  }
}

export async function createSubscriberShipment(
  subscriberId: string,
  draft: ShipmentDraft,
): Promise<FilmSubscriber> {
  const subscriber = await requireSubscriber(subscriberId);
  assertOrderOnSubscriber(subscriber, draft.order_id);

  const { data, error } = await supabase()
    .from("subscriber_shipments")
    .insert({
      subscriber_id: subscriberId,
      order_id: draft.order_id,
      shipped_on: draft.shipped_on,
      tracking_number: draft.tracking_number,
      notes: draft.notes,
    })
    .select("id")
    .single();
  if (error) raise(error, "create shipment");

  const shipmentId = (data as { id: string }).id;
  try {
    await replaceShipmentItems(shipmentId, draft.items);
  } catch (err) {
    await supabase().from("subscriber_shipments").delete().eq("id", shipmentId);
    throw err;
  }
  return requireSubscriber(subscriberId);
}

export async function updateSubscriberShipment(
  subscriberId: string,
  shipmentId: string,
  draft: ShipmentDraft,
): Promise<FilmSubscriber> {
  const subscriber = await requireSubscriber(subscriberId);
  assertOrderOnSubscriber(subscriber, draft.order_id);

  const { data, error } = await supabase()
    .from("subscriber_shipments")
    .update({
      order_id: draft.order_id,
      shipped_on: draft.shipped_on,
      tracking_number: draft.tracking_number,
      notes: draft.notes,
    })
    .eq("id", shipmentId)
    .eq("subscriber_id", subscriberId)
    .select("id")
    .maybeSingle();
  if (error) raise(error, "update shipment");
  if (!data) throw new SubscriberStorageError("We couldn’t find that shipment.", 404);

  await replaceShipmentItems(shipmentId, draft.items);
  return requireSubscriber(subscriberId);
}

export async function deleteSubscriberShipment(subscriberId: string, shipmentId: string): Promise<void> {
  const { data, error } = await supabase()
    .from("subscriber_shipments")
    .delete()
    .eq("id", shipmentId)
    .eq("subscriber_id", subscriberId)
    .select("id")
    .maybeSingle();
  if (error) raise(error, "delete shipment");
  if (!data) throw new SubscriberStorageError("That shipment is already gone.", 404);
}
