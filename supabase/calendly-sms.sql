-- SMS υπενθύμιση 2 ώρες πριν από την «Ενημερωτική» (Calendly → BulkGate).
-- Τρέξ' το μία φορά στο Supabase → SQL Editor.

create table if not exists public.sms_reminders (
  id          bigserial primary key,
  invitee_uri text not null unique,      -- ένα SMS ανά κράτηση
  event_uri   text not null,
  event_start timestamptz not null,
  name        text,
  phone       text,
  text        text,
  status      text not null,             -- sending | sent | error | no_phone
  error       text,
  sent_at     timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.sms_reminders enable row level security;  -- μόνο service key

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('calendly-sms-reminders')
where exists (select 1 from cron.job where jobname = 'calendly-sms-reminders');

-- Κάθε 5 λεπτά: το SMS φεύγει μεταξύ 2:00 και 1:55 πριν από τη συνάντηση.
select cron.schedule(
  'calendly-sms-reminders',
  '*/5 * * * *',
  $$ select net.http_get(url := 'https://withinsuccess.gr/api/calendly/reminders'); $$
);
