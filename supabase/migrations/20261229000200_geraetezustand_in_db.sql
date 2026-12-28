-- „Auf morgen“ und ausgeblendete Termine für alle Geräte und beide Apps (28.12.2026, Umzug in den Kalender).
-- Bisher lagen beide nur im Speicher des Geräts (AsyncStorage `routine-auf-morgen`, `routine-ausgeblendet`). Im Browser
-- teilen sich KiezCoins und der Kalender diesen Speicher, als getrennte Apps auf dem Handy nicht: Was jemand in KiezCoins
-- auf morgen schiebt oder ausblendet, stünde im Kalender weiter da.
-- Nur Erweiterung: Ältere App-Versionen lesen weiter ihren Gerätespeicher. Ohne diese Migration bleibt alles wie bisher.
-- Auf morgen schieben gibt es in der Datenbank nur für „x-mal pro Woche“; einmalige bekommen wie bisher morgen als Tag.

create table if not exists public.reminder_postponed (
  id uuid primary key default gen_random_uuid(),
  reminder_id uuid not null references public.reminders (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Ortsdatum des Tags, an dem sie ruht
  day date not null,
  created_at timestamptz not null default now(),
  unique (reminder_id, day)
);
create index if not exists reminder_postponed_user_idx on public.reminder_postponed (user_id, day);

alter table public.reminder_postponed enable row level security;

drop policy if exists "Eigenes Auf morgen" on public.reminder_postponed;
create policy "Eigenes Auf morgen" on public.reminder_postponed for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.reminders r where r.id = reminder_id and r.user_id = (select auth.uid()))
  );

-- Importierte Termine einzeln ausgeblendet (Daria, 2026-11-14). `event_id` ist die id, die die App für den Termin
-- führt (verbundener Kalender oder Gerät); `day` sein Tag, danach darf die Zeile weg.
create table if not exists public.routine_hidden_events (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  event_id text not null check (length(event_id) between 1 and 512),
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

alter table public.routine_hidden_events enable row level security;

drop policy if exists "Eigene ausgeblendete Termine" on public.routine_hidden_events;
create policy "Eigene ausgeblendete Termine" on public.routine_hidden_events for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.reminder_postponed, public.routine_hidden_events to authenticated;
revoke all on public.reminder_postponed, public.routine_hidden_events from anon;
