-- Kalender wie in den Entwürfen, zweites Bündel (Ziel von Maria Arkadieff, 2026-12-29: die App aus den Blättern F, G,
-- H, I). Eine Datei, damit Maria nur einmal einspielt. Ohne sie läuft die App weiter: Gründe, Notizen, Dauer und die
-- Schalter für Vorschläge bleiben dann auf dem Gerät oder fehlen. Test: supabase/tests/kalender_entwuerfe.sql.
-- Setzt 20261229001000_krank_und_fahrzeit nicht voraus.
--
-- Alles hier außer `reminders.challenge_days` und den Schaltern ist persönlich und nur für die Person selbst lesbar
-- (Entscheidung Koordinator, 2026-12-29): nie in Posts, Gruppen, gemeinsamen Kalendern, Vergleich oder an Dritte.

-- 1. Gründe für Pausen über einen oder mehrere Tage (Maria, 2026-12-29, 11:00–11:05): „Ich bin heute krank“, „Ich bin
--    auf Reise“, „Ich habe Besuch und andere wichtige Pläne“, in der Statistik getrennt gezählt. Eine Zeit gilt für
--    alle Habits der Person; die Tage zählen nicht als verpasst. Der Grund ist ein kurzes Wort, damit weitere Gründe ohne
--    Umbau dazukommen (die App kennt sick, travel, plans). Krank ist eine Gesundheitsangabe.
create table if not exists public.habit_breaks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null check (reason ~ '^[a-z_]{1,20}$'),
  from_date date not null,
  until_date date not null,
  created_at timestamptz not null default now(),
  check (until_date >= from_date and until_date - from_date <= 366)
);
create index if not exists habit_breaks_user_idx on public.habit_breaks (user_id, until_date desc);
alter table public.habit_breaks enable row level security;
drop policy if exists "Eigene Pausen" on public.habit_breaks;
create policy "Eigene Pausen" on public.habit_breaks
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.habit_breaks from anon;
grant select, insert, update, delete on public.habit_breaks to authenticated;
comment on table public.habit_breaks is
  'Pausen über Tage mit Grund (sick, travel, plans). Gilt für alle Habits der Person, zählt nicht als verpasst. Nur für die Person selbst.';

-- 2. Notiz je Termin (Blatt G „Nur für Dich“): auch an Terminen aus verbundenen Kalendern und gemeinsamen Kalendern,
--    Schlüssel wie bei der Fahrzeit (Art und Id des Eintrags).
create table if not exists public.entry_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  entry_kind text not null check (entry_kind in ('reminder', 'group', 'calendar')),
  entry_id text not null check (length(entry_id) between 1 and 300),
  note text not null check (length(note) between 1 and 2000),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_kind, entry_id)
);
alter table public.entry_notes enable row level security;
drop policy if exists "Eigene Notizen" on public.entry_notes;
create policy "Eigene Notizen" on public.entry_notes
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.entry_notes from anon;
grant select, insert, update, delete on public.entry_notes to authenticated;
comment on table public.entry_notes is 'Eigene Notiz zu einem Termin (Blatt G „Nur für Dich“). Nur für die Person selbst.';

-- 3. Me-Challenge mit Dauer (Blatt H „Tag 12 von 30“): Zahl der Tage und erster Tag. Ohne erste Tag gilt der Tag des
--    Anlegens. Ohne Dauer ist ein Habit eine Gewohnheit ohne Ende wie bisher.
alter table public.reminders
  add column if not exists challenge_days smallint check (challenge_days is null or challenge_days between 2 and 366),
  add column if not exists challenge_from date;

-- 4. Passende Uhrzeit vorschlagen (Blatt I, Bau-Thread 2026-12-29): an für alle, je Habit abschaltbar
alter table public.profile_settings add column if not exists suggest_times boolean not null default true;
alter table public.reminders add column if not exists suggest boolean not null default true;
