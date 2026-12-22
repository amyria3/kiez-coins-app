-- KI-Kater (Maria Arkadieff, 2026-12-22): Die Person schreibt dem Kater in „Meine Struktur“, die Edge Function
-- `kater` ändert damit ihre Aufgaben, Termine und Stapel. Läuft auch mehrfach ohne Fehler.

-- 1. Tagesgrenze: nur der Zeitpunkt jeder Nachricht, kein Text. Die Function zählt und räumt mit dem Service-Schlüssel
--    auf (Einträge älter als zwei Tage). Ohne Policies: Niemand außer ihr liest oder schreibt die Tabelle.
create table if not exists public.kater_nachrichten (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.kater_nachrichten is
  'Zeitpunkte der Nachrichten an den KI-Kater, nur für die Tagesgrenze (Edge Function kater). Kein Text.';
create index if not exists kater_nachrichten_person_zeit on public.kater_nachrichten (user_id, created_at desc);
alter table public.kater_nachrichten enable row level security;
revoke all on public.kater_nachrichten from anon, authenticated;

-- 2. Feature-Freischaltung (20261110001100): für alle an (AGENTS.md: nichts ist von Anfang an aus)
insert into public.features (key, name, description, default_on, note) values
  ('kater_ki', 'KI-Kater', 'Dem Kater in „Meine Struktur“ schreiben; er legt Aufgaben und Termine an, verschiebt und hakt sie ab', true,
   'Für alle (Maria Arkadieff, 2026-12-22)')
on conflict (key) do nothing;

-- 3. Notaus (20261207000100): Häkchen bei kater_ki sperrt die Function sofort, die App blendet das Feld aus
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('kater_ki', 'KI-Kater', 'Nachrichten an den Kater in „Meine Struktur“ (Edge Function kater, Anthropic)', '{}')
  on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung, pfade = excluded.pfade;
end;
$$;
