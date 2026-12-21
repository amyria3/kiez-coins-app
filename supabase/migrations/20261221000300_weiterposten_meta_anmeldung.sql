-- Facebook und Instagram mit einem Tipp verbinden (Maria Arkadieff, 21.12.2026: „Ja, vereinfachen, unbedingt“).
-- Wie bei LinkedIn meldet sich die Person bei Meta an; die Edge Function `meta-anmeldung` holt den Zugang und
-- speichert ihn verschlüsselt (crosspost_save). Vorher musste jede Person bei Meta for Developers eine eigene App
-- anlegen und den Token von Hand holen.
--
-- 1. Offene Anmeldungen: verbindet die Rückkehr von Meta mit der Person. Nur die Edge Functions lesen und schreiben.
--    Eine Zeile gilt 10 Minuten und wird bei der Rückkehr gelöscht.
-- 2. Funktion `weiterposten_meta_anmeldung`, Standard aus: Solange Meta die KiezCoins-App nicht geprüft hat, klappt die
--    Anmeldung nur für Personen mit einer Rolle in der App. Moderatorinnen sehen den Knopf immer, alle anderen die
--    Anleitung mit Token. Nach der Prüfung durch Meta: default_on auf true.
-- 3. Täglich um 4:20 Uhr (Berlin) Instagram-Zugänge verlängern, die in den nächsten 20 Tagen ablaufen oder deren
--    Ablauf unbekannt ist. Instagram-Token halten 60 Tage und lassen sich ab einem Tag Alter verlängern.
-- Voraussetzung: 20261128000100_weiterposten_linkedin.sql (expires_at). Läuft auch mehrfach ohne Fehler.

create table if not exists public.meta_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'facebook')),
  return_to text not null,
  created_at timestamptz not null default now()
);
alter table public.meta_oauth_states enable row level security;
revoke all on public.meta_oauth_states from anon, authenticated;

insert into public.features (key, name, description, default_on, note) values
  ('weiterposten_meta_anmeldung', 'Mit Facebook und Instagram anmelden', 'Facebook und Instagram mit einem Tipp verbinden statt mit Token', false,
   'Aus, bis Meta die KiezCoins-App geprüft hat (Maria Arkadieff, 2026-12-21)')
on conflict (key) do update set name = excluded.name, description = excluded.description, note = excluded.note;

-- cron.schedule ersetzt einen Auftrag mit demselben Namen
select cron.schedule('instagram-verlaengern', '20 3 * * *', $$select net.http_post(
  url := 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/meta-anmeldung',
  body := '{"action":"refresh"}'::jsonb,
  headers := '{"Content-Type": "application/json"}'::jsonb
)$$);
