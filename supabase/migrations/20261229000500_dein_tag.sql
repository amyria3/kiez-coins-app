-- „Dein Tag“ (Blatt M, Maria Arkadieff, 2026-12-28 23:43: „Ja passt“): Vor dem Tagesbeginn und nach dem Feierabend
-- schiebt der Kalender Offenes nicht mehr in die Zeit. Je Konto zwei Uhrzeiten, je Eintrag zwei Ausnahmen.
-- Nur Erweiterung: Spalten mit Standardwert, eine neue Tabelle. Ältere Apps lesen und schreiben weiter wie bisher.

-- Je Eintrag: darf auch vor dem Tagesbeginn oder nach dem Feierabend eingeschoben werden
alter table public.reminders add column if not exists fits_early boolean not null default false;
alter table public.reminders add column if not exists fits_late boolean not null default false;

-- Je Konto: Tagesbeginn und Feierabend. Eigene Tabelle statt `profiles`, weil Profile für andere lesbar sind und
-- diese Zeiten niemanden sonst etwas angehen. Ohne Zeile gelten 08:00 und 21:00.
create table if not exists public.routine_day (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  day_start time not null default '08:00',
  day_end time not null default '21:00',
  updated_at timestamptz not null default now(),
  constraint routine_day_order check (day_start < day_end)
);

alter table public.routine_day enable row level security;

drop policy if exists "Eigener Tag" on public.routine_day;
create policy "Eigener Tag" on public.routine_day for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.routine_day to authenticated;
revoke all on public.routine_day from anon;
