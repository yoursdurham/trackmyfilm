-- ============================================================
-- Migration 036 — Film subscription customers
-- Run in: Supabase Dashboard → SQL Editor → New Query
--
-- This file is NOT applied by the app. Run it yourself.
-- Safe to run again.
--
-- Staff routes use the service role, which bypasses RLS.
-- anon and authenticated have no grants and no permissive
-- policy, so the Data API cannot read or write these tables.
-- Nothing here is public.
-- ============================================================

create table if not exists public.film_subscribers (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete set null,
  name text not null,
  email text not null,
  plan text not null,
  status text not null default 'active',
  start_date date not null,
  squarespace_order_number text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint film_subscribers_name_present check (char_length(btrim(name)) > 0),
  constraint film_subscribers_name_length check (char_length(name) <= 200),
  constraint film_subscribers_email_present check (char_length(btrim(email)) > 0),
  constraint film_subscribers_email_length check (char_length(email) <= 320),
  constraint film_subscribers_plan_check check (plan in ('35mm', '120', 'polaroid')),
  constraint film_subscribers_status_check check (status in ('active', 'paused', 'canceled')),
  constraint film_subscribers_order_number_length check (
    squarespace_order_number is null or char_length(squarespace_order_number) <= 80
  ),
  constraint film_subscribers_notes_length check (
    notes is null or char_length(notes) <= 4000
  )
);

create index if not exists film_subscribers_customer_id_idx
  on public.film_subscribers (customer_id);

create index if not exists film_subscribers_email_lower_idx
  on public.film_subscribers (lower(btrim(email)));

create index if not exists film_subscribers_status_plan_idx
  on public.film_subscribers (status, plan);

create table if not exists public.subscriber_perk_uses (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.film_subscribers (id) on delete cascade,
  perk_code text not null,
  used_on date not null,
  film_order_id uuid references public.film_orders (id) on delete set null,
  order_number text,
  notes text,
  created_at timestamptz not null default now(),
  constraint subscriber_perk_uses_perk_code_check check (
    perk_code in ('SUBFREEPRINTS', 'SUBDEV20', 'SUBPRINTS40')
  ),
  constraint subscriber_perk_uses_order_number_length check (
    order_number is null or char_length(order_number) <= 80
  ),
  constraint subscriber_perk_uses_notes_length check (
    notes is null or char_length(notes) <= 4000
  )
);

create index if not exists subscriber_perk_uses_subscriber_id_idx
  on public.subscriber_perk_uses (subscriber_id);

create index if not exists subscriber_perk_uses_film_order_id_idx
  on public.subscriber_perk_uses (film_order_id);

create index if not exists subscriber_perk_uses_subscriber_perk_used_idx
  on public.subscriber_perk_uses (subscriber_id, perk_code, used_on);

-- One free set of prints per subscriber per calendar month of used_on.
-- used_on is a date, so the month does not depend on a session time zone.
create unique index if not exists subscriber_perk_uses_one_free_print_per_month
  on public.subscriber_perk_uses (
    subscriber_id,
    (extract(year from used_on)),
    (extract(month from used_on))
  )
  where perk_code = 'SUBFREEPRINTS';

alter table public.film_subscribers enable row level security;
alter table public.subscriber_perk_uses enable row level security;

alter table public.film_subscribers force row level security;
alter table public.subscriber_perk_uses force row level security;

revoke all on table public.film_subscribers from public, anon, authenticated;
revoke all on table public.subscriber_perk_uses from public, anon, authenticated;

grant all on table public.film_subscribers to service_role;
grant all on table public.subscriber_perk_uses to service_role;

drop policy if exists film_subscribers_no_api_access on public.film_subscribers;
create policy film_subscribers_no_api_access
  on public.film_subscribers
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists subscriber_perk_uses_no_api_access on public.subscriber_perk_uses;
create policy subscriber_perk_uses_no_api_access
  on public.subscriber_perk_uses
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.film_subscribers is
  'Film subscription customers at Yours,. Staff routes use the service role. anon and authenticated cannot read or write this table.';

comment on table public.subscriber_perk_uses is
  'Squarespace discount codes used by a film subscriber. SUBFREEPRINTS is once per calendar month. Service role only.';
