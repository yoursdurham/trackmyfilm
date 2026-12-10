-- ============================================================
-- Migration 038 — Subscriber codes email log
-- Run in: Supabase Dashboard → SQL Editor → New Query
--
-- This file is NOT applied by the app. Run it yourself after 037.
-- Safe to run again.
--
-- Staff routes use the service role, which bypasses RLS.
-- anon and authenticated have no grants and no permissive
-- policy, so the Data API cannot read or write this table.
-- Nothing here is public.
-- ============================================================

create table if not exists public.subscriber_emails (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.film_subscribers (id) on delete cascade,
  template text not null,
  to_email text not null,
  resend_id text,
  sent_at timestamptz not null default now(),
  status text not null,
  error text,
  constraint subscriber_emails_template_check check (template in ('subscriber_codes')),
  constraint subscriber_emails_template_length check (char_length(template) <= 80),
  constraint subscriber_emails_to_email_present check (char_length(btrim(to_email)) > 0),
  constraint subscriber_emails_to_email_length check (char_length(to_email) <= 320),
  constraint subscriber_emails_resend_id_length check (
    resend_id is null or char_length(resend_id) <= 120
  ),
  constraint subscriber_emails_status_check check (status in ('sent', 'failed')),
  constraint subscriber_emails_error_length check (
    error is null or char_length(error) <= 500
  ),
  constraint subscriber_emails_result_check check (
    (status = 'sent' and resend_id is not null and error is null)
    or (status = 'failed' and error is not null and char_length(btrim(error)) > 0)
  )
);

create index if not exists subscriber_emails_subscriber_id_sent_idx
  on public.subscriber_emails (subscriber_id, sent_at desc);

alter table public.subscriber_emails enable row level security;
alter table public.subscriber_emails force row level security;

revoke all on table public.subscriber_emails from public, anon, authenticated;
grant all on table public.subscriber_emails to service_role;

drop policy if exists subscriber_emails_no_api_access on public.subscriber_emails;
create policy subscriber_emails_no_api_access
  on public.subscriber_emails
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.subscriber_emails is
  'Emails sent to a film subscriber at Yours,. Staff routes use the service role. anon and authenticated cannot read or write this table.';
