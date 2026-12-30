-- Wünsche für fehlende Funktionen von kiezcoins.de/de/wunsch und /en/feature-request (Maria Arkadieff, 2026-12-30:
-- „einfache Seite hierfür. Sehr simpel“ für „Feature missing? We will very probably implement it for you on request.“
-- auf der Kalender-Seite, dazu „mit der Möglichkeit von Screenshot“).
--
-- Wie faq_fragen: Tabelle und Speicher sind von außen weder lesbar noch beschreibbar (RLS an, keine Policy, Bucket
-- privat). Geschrieben wird nur über die Edge Function `wunsch` (ohne Anmeldung, Aufrufgrenze je Anschluss), die die
-- Bilder prüft. Maria liest die Wünsche im Table Editor, die Screenshots unter Storage › wuensche; `beantwortet_at`
-- setzt sie von Hand.
--
-- Löschfrist: Wunsch und Screenshots verschwinden 180 Tage nach dem Eingang. Die Function `wunsch` räumt täglich auf
-- (Auftrag `wuensche-aufraeumen`), weil Dateien in storage.objects nur über die Speicher-Schnittstelle gelöscht
-- werden dürfen.

create table if not exists public.wuensche (
  id bigint generated always as identity primary key,
  wunsch text not null check (length(wunsch) between 5 and 2000),
  -- nur, wenn die Person eine Antwort möchte
  email text check (email is null or length(email) <= 254),
  sprache text not null default 'de' check (sprache in ('de', 'en')),
  -- von welcher Seite der Wunsch kam, z. B. 'kalender-app'
  von text check (von is null or von ~ '^[a-z0-9-]{1,40}$'),
  -- Pfade im Bucket wuensche, höchstens drei
  bilder text[] not null default '{}' check (cardinality(bilder) <= 3),
  created_at timestamptz not null default now(),
  beantwortet_at timestamptz
);
alter table public.wuensche enable row level security;
revoke all on table public.wuensche from anon, authenticated;
create index if not exists wuensche_created_at_idx on public.wuensche (created_at);

-- Speicher: privat, je Datei höchstens 5 MB, nur Bilder. Keine Policy, also nur service_role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wuensche', 'wuensche', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Notaus: Häkchen sperrt neue Wünsche (Function antwortet 503), Aufräumen läuft weiter
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('wunsch', 'Wünsche auf kiezcoins.de', 'Edge Function wunsch: Formular „Fehlt eine Funktion?“ mit Screenshots. Die Seite zeigt dann die Mail-Adresse.', '{}')
  on conflict (key) do nothing;
end;
$$;

-- Täglich um 4:23 Uhr (UTC) aufräumen; cron.schedule ersetzt einen Auftrag mit demselben Namen
select cron.schedule('wuensche-aufraeumen', '23 4 * * *', $$select net.http_post(
  url := 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/wunsch',
  body := '{"aufraeumen":true}'::jsonb,
  headers := private.intern_kopf()
)$$);
