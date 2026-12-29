-- Kalender wie in den Entwürfen (Blätter F, G, H; Ziel von Maria Arkadieff, 2026-12-29). Zwei Teile, gebündelt, damit
-- nicht ständig eine Migration kommt. Ohne diese Migration läuft die App weiter: „krank“ wird dann als Pausentag
-- gespeichert, und es gibt keine Fahrzeit. Test: supabase/tests/krank_und_fahrzeit.sql.
--
-- Beides sind persönliche Angaben und nur für die Person selbst lesbar (Entscheidung Koordinator, 2026-12-29): nie in
-- Posts, Gruppen, gemeinsamen Kalendern, Vergleich oder an Dritte. Keine Funktion mit security definer liest sie.

-- 1. „Ich bin heute krank“ getrennt vom Pausentag (Blatt H, Habit halten). Beides setzt den Tag aus und zählt nicht als
--    verpasst; neu ist nur der Grund. Krank ist eine Gesundheitsangabe. reminder_skipped hat seit 20261127000100 nur
--    die Regel „Eigene Aussetzer“; Funktionen, die die Tabelle lesen (kater_schubser, gemeinsame_kalender), zählen nur
--    Tage und lesen `reason` nicht.
alter table public.reminder_skipped
  add column if not exists reason text not null default 'pause';
do $$ begin
  alter table public.reminder_skipped add constraint reminder_skipped_reason_check check (reason in ('pause', 'sick'));
exception when duplicate_object then null;
end $$;
comment on column public.reminder_skipped.reason is
  'Grund des Aussetzens: pause (Pausentag) oder sick (krank). Gesundheitsangabe, nur für die Person selbst.';

-- 2. Fahrzeit (Blatt G: „Wie kommst Du hin?“, „Losfahren · 18 Min.“). Ohne Dienst (Entscheidung Koordinator,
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

-- 3. Mehrere Links je Eintrag mit Titel (Blatt H, Maria 2026-12-28, 16:09: „Links zu Habits, z. B. Spotify, YouTube,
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
