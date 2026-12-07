-- ============================================================
-- Migration 037 — Subscriber billing frequency, orders, shipments
-- Run in: Supabase Dashboard → SQL Editor → New Query
--
-- This file is NOT applied by the app. Run it yourself after 036.
-- Safe to run again.
--
-- Staff routes use the service role, which bypasses RLS.
-- anon and authenticated have no grants and no permissive
-- policy, so the Data API cannot read or write these tables.
-- Nothing here is public.
-- ============================================================

alter table public.film_subscribers
  add column if not exists frequency text not null default 'monthly';

alter table public.film_subscribers
  alter column frequency set default 'monthly';

update public.film_subscribers
  set frequency = 'monthly'
  where frequency is null;

alter table public.film_subscribers
  alter column frequency set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'film_subscribers_frequency_check'
      and conrelid = 'public.film_subscribers'::regclass
  ) then
    alter table public.film_subscribers
      add constraint film_subscribers_frequency_check
      check (frequency in ('monthly', 'quarterly'));
  end if;
end $$;

comment on column public.film_subscribers.frequency is
  'How often this subscriber is billed: monthly, or quarterly (every 3 months). Defaults to monthly.';

create table if not exists public.subscriber_orders (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.film_subscribers (id) on delete cascade,
  placed_on date not null,
  amount numeric(10, 2),
  reference text,
  notes text,
  created_at timestamptz not null default now(),
  constraint subscriber_orders_amount_nonnegative check (amount is null or amount >= 0),
  constraint subscriber_orders_reference_length check (
    reference is null or char_length(reference) <= 120
  ),
  constraint subscriber_orders_notes_length check (
    notes is null or char_length(notes) <= 4000
  )
);

create index if not exists subscriber_orders_subscriber_placed_idx
  on public.subscriber_orders (subscriber_id, placed_on desc);

create table if not exists public.subscriber_shipments (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.film_subscribers (id) on delete cascade,
  order_id uuid,
  shipped_on date not null,
  tracking_number text,
  notes text,
  created_at timestamptz not null default now(),
  constraint subscriber_shipments_order_id_fkey
    foreign key (order_id) references public.subscriber_orders (id) on delete set null,
  constraint subscriber_shipments_tracking_length check (
    tracking_number is null or char_length(tracking_number) <= 80
  ),
  constraint subscriber_shipments_notes_length check (
    notes is null or char_length(notes) <= 4000
  )
);

alter table public.subscriber_shipments
  add column if not exists order_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'subscriber_shipments_order_id_fkey'
      and conrelid = 'public.subscriber_shipments'::regclass
  ) then
    alter table public.subscriber_shipments
      add constraint subscriber_shipments_order_id_fkey
      foreign key (order_id) references public.subscriber_orders (id) on delete set null;
  end if;
end $$;

create index if not exists subscriber_shipments_subscriber_shipped_idx
  on public.subscriber_shipments (subscriber_id, shipped_on desc);

create index if not exists subscriber_shipments_order_id_idx
  on public.subscriber_shipments (order_id);

create table if not exists public.subscriber_shipment_items (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.subscriber_shipments (id) on delete cascade,
  film_name text not null,
  format text,
  quantity integer not null default 1,
  constraint subscriber_shipment_items_film_name_present check (char_length(btrim(film_name)) > 0),
  constraint subscriber_shipment_items_film_name_length check (char_length(film_name) <= 120),
  constraint subscriber_shipment_items_format_length check (
    format is null or char_length(format) <= 40
  ),
  constraint subscriber_shipment_items_quantity_positive check (quantity > 0)
);

create index if not exists subscriber_shipment_items_shipment_id_idx
  on public.subscriber_shipment_items (shipment_id);

alter table public.subscriber_orders enable row level security;
alter table public.subscriber_shipments enable row level security;
alter table public.subscriber_shipment_items enable row level security;

alter table public.subscriber_orders force row level security;
alter table public.subscriber_shipments force row level security;
alter table public.subscriber_shipment_items force row level security;

revoke all on table public.subscriber_orders from public, anon, authenticated;
revoke all on table public.subscriber_shipments from public, anon, authenticated;
revoke all on table public.subscriber_shipment_items from public, anon, authenticated;

grant all on table public.subscriber_orders to service_role;
grant all on table public.subscriber_shipments to service_role;
grant all on table public.subscriber_shipment_items to service_role;

drop policy if exists subscriber_orders_no_api_access on public.subscriber_orders;
create policy subscriber_orders_no_api_access
  on public.subscriber_orders
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists subscriber_shipments_no_api_access on public.subscriber_shipments;
create policy subscriber_shipments_no_api_access
  on public.subscriber_shipments
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists subscriber_shipment_items_no_api_access on public.subscriber_shipment_items;
create policy subscriber_shipment_items_no_api_access
  on public.subscriber_shipment_items
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.subscriber_orders is
  'Subscription orders placed for a film subscriber at Yours,. Staff routes use the service role. anon and authenticated cannot read or write this table.';

comment on table public.subscriber_shipments is
  'Film sent to a subscriber. order_id is optional; deleting the order keeps the shipment and clears the link. Service role only.';

comment on table public.subscriber_shipment_items is
  'Film lines on a subscriber shipment. format is optional, for example 35mm, 120, or Polaroid. Service role only.';

comment on column public.subscriber_shipments.order_id is
  'Optional link to the subscriber order these films went out with. Null when the shipment is not tied to an order.';
