-- Stapel (Daria, 2026-11-30: „Ich möchte Erinnerungen an mich, To-dos mit Fälligkeit oder ohne, einmalige Aufgaben in
-- Stapeln ablegen“). Ein Stapel ist eine benannte Sammlung eigener einmaliger Erinnerungen, z. B. „Umzug“. Jede
-- Erinnerung liegt auf höchstens einem Stapel. Wird der Stapel gelöscht, bleiben seine Erinnerungen als einzelne Karten.
-- Dazu: einmalige Erinnerungen ohne Datum („Ohne Datum“ im Formular). Ohne diese Migration zeigt die App keine Stapel
-- und bietet „Ohne Datum“ nicht an. Läuft mehrfach ohne Fehler.

-- 1. Stapel, nur für die Person selbst
create table if not exists public.reminder_stacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  -- Ziel des zusammengesetzten Fremdschlüssels unten: Eine Erinnerung liegt nur auf eigenen Stapeln
  unique (id, user_id)
);
create index if not exists reminder_stacks_user_idx on public.reminder_stacks (user_id, created_at);

alter table public.reminder_stacks enable row level security;
drop policy if exists "Eigene Stapel" on public.reminder_stacks;
create policy "Eigene Stapel" on public.reminder_stacks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 2. Erinnerung auf einem Stapel. Fremdschlüssel über (stack_id, user_id): Ein fremder Stapel scheitert schon an der
--    Datenbank, nicht erst an der App. Beim Löschen des Stapels wird nur stack_id leer, user_id bleibt.
alter table public.reminders add column if not exists stack_id uuid;
alter table public.reminders drop constraint if exists reminders_stack_fkey;
alter table public.reminders add constraint reminders_stack_fkey
  foreign key (stack_id, user_id) references public.reminder_stacks (id, user_id) on delete set null (stack_id);
create index if not exists reminders_stack_idx on public.reminders (stack_id) where stack_id is not null;

-- 3. Einmalig ohne Datum: keine der drei Arten gesetzt. Bisher genau eine Art (20261110000200_erinnerung_einmal).
--    Ohne Datum gibt es auch keine Uhrzeit.
alter table public.reminders drop constraint if exists reminders_art;
alter table public.reminders add constraint reminders_art
  check (num_nonnulls(per_week, nullif(coalesce(cardinality(weekdays), 0), 0), on_date) <= 1);
alter table public.reminders drop constraint if exists reminders_ohne_datum_ohne_zeit;
alter table public.reminders add constraint reminders_ohne_datum_ohne_zeit
  check (num_nonnulls(per_week, nullif(coalesce(cardinality(weekdays), 0), 0), on_date) = 1 or (at_time is null and until_time is null));
