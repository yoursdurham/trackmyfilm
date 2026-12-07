-- ============================================================
-- Migration 035 — Squarespace order date on film_orders
-- Run in: Supabase Dashboard → SQL Editor → New Query
-- Safe to run again.
--
-- This file is NOT applied by the app. Run it yourself.
--
-- dropoff_date stays the day the film was entered at the shop.
-- order_date is the Squarespace order day, when that is known.
-- Existing rows stay null. There is no backfill.
-- A nullable column with no default does not rewrite the table.
-- Customers are not granted this column. Staff use the service role.
-- ============================================================

alter table public.film_orders
  add column if not exists order_date date;

comment on column public.film_orders.order_date is
  'Calendar day the customer placed the Squarespace order. Null for hand-entered drop-offs and for orders created before this column. Not the shop drop-off day.';
