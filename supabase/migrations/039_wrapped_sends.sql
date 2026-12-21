-- ============================================================
-- Migration 039 — 2026 Wrapped send log
-- Run in: Supabase Dashboard → SQL Editor → New Query
--
-- This file is NOT applied by the app. Run it yourself.
-- Safe to run again. It does not send email.
--
-- One live row per customer email per year. A re-run of the
-- Wrapped sender skips addresses already recorded here.
-- Test sends are not stored, so a test never blocks the live send.
-- Staff routes use the service role. anon and authenticated have
-- no access.
-- ============================================================

create table if not exists public.wrapped_sends (
  id uuid primary key default gen_random_uuid(),
  year integer not null check (year >= 2026 and year <= 2100),
  email text not null,
  sent_at timestamptz not null default now(),
  resend_id text,
  constraint wrapped_sends_email_year unique (year, email)
);

create index if not exists wrapped_sends_year_sent_idx
  on public.wrapped_sends (year, sent_at desc);

alter table public.wrapped_sends enable row level security;
alter table public.wrapped_sends force row level security;

revoke all on table public.wrapped_sends from public, anon, authenticated;
grant all on table public.wrapped_sends to service_role;
