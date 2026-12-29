-- Kalender wie in den Entwürfen (Ziel von Maria Arkadieff, 2026-12-29: die App aus den Blättern F, G, H, I). Eine Datei
-- für alles, damit Maria nur einmal einspielt; sie ersetzt den Entwurf 20261229001000_krank_und_fahrzeit (#1339, nie
-- eingespielt). Ohne sie läuft die App weiter: Gründe, Notizen, Fahrzeit, Dauer und die Schalter für Vorschläge fehlen
-- dann oder bleiben auf dem Gerät. Test: supabase/tests/kalender_entwuerfe.sql.
--
-- Pausen mit Grund, Notizen, Zuhause und Fahrzeiten sind persönlich und nur für die Person selbst lesbar (Entscheidung
-- Koordinator, 2026-12-29): nie in Posts, Gruppen, gemeinsamen Kalendern, Vergleich oder an Dritte. Keine Funktion mit
-- security definer liest sie. „Krank“ hängt nicht mehr am einzelnen Aussetzer (`reminder_skipped` bleibt der
-- Pausentag je Habit), sondern ist eine Pause für alle Habits (Koordinator, 2026-12-29).

-- 1. Gründe für Pausen über einen oder mehrere Tage (Maria, 2026-12-29, 11:00–11:05): „Ich bin heute krank“, „Ich bin
--    auf Reise“, „Ich habe Besuch und andere wichtige Pläne“, in der Statistik getrennt gezählt. Eine Zeit gilt für
--    alle Habits der Person (Koordinator, 2026-12-29); die Tage zählen nicht als verpasst. Der Grund ist ein kurzes Wort, damit weitere Gründe ohne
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

-- 5. Fahrzeit (Blatt G: „Wie kommst Du hin?“, „Losfahren · 18 Min.“). Ohne Dienst (Entscheidung Koordinator,
--    2026-12-29): Die App schätzt aus der Luftlinie zwischen Zuhause und Ort, die Person kann die Zeit selbst eintragen.
--    Eine Schätzung ist als solche gespeichert (`estimated`), damit die App „ca.“ davor schreibt.

-- Zuhause: nur ein auf rund 100 m gerundeter Punkt (drei Nachkommastellen), nur für die Person selbst
create table if not exists public.travel_home (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  latitude numeric(6, 3) not null check (latitude between -90 and 90),
  longitude numeric(6, 3) not null check (longitude between -180 and 180),
  updated_at timestamptz not null default now()
);
alter table public.travel_home enable row level security;
drop policy if exists "Eigenes Zuhause" on public.travel_home;
create policy "Eigenes Zuhause" on public.travel_home for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Fahrzeit je Eintrag: eigene Termine (reminder), Gruppentermine (group) und verbundene Kalender (calendar, Kennung des
-- Termins aus dem Abo). Eine eigene Tabelle statt Spalten an den Einträgen, damit sie bei geteilten Terminen und in
-- Gruppen nie mitgelesen wird. `place` ist der Ort, wie er am Eintrag stand: So merkt sich die App die Zeit je Ort.
create table if not exists public.travel_times (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  entry_kind text not null check (entry_kind in ('reminder', 'group', 'calendar')),
  entry_id text not null check (length(entry_id) between 1 and 300),
  place text check (place is null or length(place) <= 300),
  mode text not null check (mode in ('bike', 'transit', 'car', 'walk')),
  minutes smallint not null check (minutes between 1 and 600),
  estimated boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, entry_kind, entry_id)
);
create index if not exists travel_times_place_idx on public.travel_times (user_id, place, updated_at desc);
alter table public.travel_times enable row level security;
drop policy if exists "Eigene Fahrzeiten" on public.travel_times;
create policy "Eigene Fahrzeiten" on public.travel_times for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Gäste und Abrufe ohne Anmeldung sehen nichts
revoke all on public.travel_home, public.travel_times from anon;

-- 6. Mehrere Links je Eintrag mit Titel (Blatt H, Maria 2026-12-28, 16:09: „Links zu Habits, z. B. Spotify, YouTube,
--    beliebig“). Die bisherige Spalte `link` bleibt für alte App-Fassungen; die App zeigt `links`, wenn es gesetzt ist.
alter table public.reminders
  add column if not exists links jsonb;
do $$ begin
  alter table public.reminders add constraint reminders_links_check check (
    links is null
    or (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 10 and length(links::text) <= 5000)
  );
exception when duplicate_object then null;
end $$;
comment on column public.reminders.links is 'Links mit Titel: [{"url": "https://…", "title": "Laufen mit 160 BPM"}], höchstens 10.';
