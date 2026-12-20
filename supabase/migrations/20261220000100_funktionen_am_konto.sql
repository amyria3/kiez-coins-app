-- Funktionswahl am Konto (Maria Arkadieff, 20.12.2026: „Ja, bitte“).
-- Was unter Dein Konto › Funktionen und in der Einführung geschaltet wird (Modi, Routine, Kalender, Schaufenster,
-- Weiterposten, Bilder und Textposts, Standard, Schnellzugriff), lag bis jetzt nur auf dem Gerät. Ab jetzt am Konto,
-- damit es auf jedem Gerät gilt. Die App lädt beim ersten Öffnen nach dem Update den Stand vom Gerät hoch, solange
-- die Spalte leer ist (src/data/featuresAccount.ts). Katerlaute bleiben am Gerät.
--
-- Lesen und Ändern regeln die vorhandenen Richtlinien „Eigene Einstellungen lesen“ und „Eigene Einstellungen ändern“:
-- nur die eigene Zeile. Leer (null) heißt: noch nichts am Konto, die App nimmt den Stand vom Gerät.

alter table public.profile_settings
  add column if not exists funktionen jsonb;

alter table public.profile_settings
  drop constraint if exists profile_settings_funktionen_check;
alter table public.profile_settings
  add constraint profile_settings_funktionen_check
  check (funktionen is null or (jsonb_typeof(funktionen) = 'object' and octet_length(funktionen::text) <= 8192));

comment on column public.profile_settings.funktionen is
  'Funktionswahl der Person (Modi, Routine, Kalender, Schaufenster, Weiterposten, Standard, Schnellzugriff), aus src/data/features.ts. Ohne Katerlaute, die bleiben am Gerät.';
