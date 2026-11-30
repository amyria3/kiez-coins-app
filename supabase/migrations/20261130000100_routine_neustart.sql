-- Routine: Neu anfangen, ruhende Vorhaben, Termine ohne Teilnahme und das Befinden des Tages (Daria, 2026-11-30)

-- 1. Neu anfangen: Der Tag des Neustarts. Davor zählt im Kalender nichts mehr als ausgefallen.
create table if not exists public.routine_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now()
);
create index if not exists routine_resets_user_day_idx on public.routine_resets (user_id, day desc);
alter table public.routine_resets enable row level security;
drop policy if exists "Eigene Neustarts" on public.routine_resets;
create policy "Eigene Neustarts" on public.routine_resets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 2. Wie eine Erinnerung endet: dazu „rested“ (ruht nach einem Neustart, zählt nicht als aufgegeben) und
--    „not_attended“ (Termin hat nicht geklappt, zählt nicht als ausgefallen)
alter table public.reminders drop constraint if exists reminders_ended_as_check;
alter table public.reminders add constraint reminders_ended_as_check
  check (ended_as is null or ended_as in ('given_up', 'cancelled', 'deleted', 'rested', 'not_attended'));

-- 3. Befinden des Tages: die Antwort auf „Wie geht's Dir heute?“, eine je Tag. Gesundheitsangabe (Art. 9 DSGVO):
--    Nur die Person selbst liest und schreibt sie, beim Löschen des Kontos verschwindet sie.
create table if not exists public.routine_moods (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day date not null,
  mood text not null check (mood in ('exzellent', 'gut', 'geht-so', 'krank')),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.routine_moods enable row level security;
drop policy if exists "Eigenes Befinden" on public.routine_moods;
create policy "Eigenes Befinden" on public.routine_moods for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
