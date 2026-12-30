-- Nachrichten zwischen Person und Vertrauensperson in KiezCoins Digital Detox (Maria Arkadieff, 2026-12-30: „Ich sollte
-- mit ihm / ihr schreiben können“, unter der Bitte um Freigabe). Eine Unterhaltung je Paar: `device` ist die Person, die
-- sperrt, `from_trusted` sagt, wer schreibt. Nachrichten verschwinden nach 30 Tagen (die Edge Function räumt auf), wie
-- im Chat von KiezCoins nach einem Monat. Endet die Kopplung, löscht die Function die Unterhaltung mit.
-- Rein ergänzend: neue Tabelle, nur die Edge Function `detox` greift mit dem Dienstschlüssel zu.
-- Test: supabase/tests/detox_nachrichten.sql.

create table if not exists public.detox_messages (
  id uuid primary key default gen_random_uuid(),
  device uuid not null references public.detox_devices(id) on delete cascade,
  from_trusted boolean not null,
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
comment on table public.detox_messages is 'Nachrichten zwischen Person und Vertrauensperson in Digital Detox. Nur für die Edge Function detox.';
create index if not exists detox_messages_device on public.detox_messages (device, created_at);

alter table public.detox_messages enable row level security;
revoke all on public.detox_messages from public, anon, authenticated;
