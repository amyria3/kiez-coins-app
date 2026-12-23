-- „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22): Im Gespräch auf „Auf eine Frotzerei“ zeigt die Person dem Kater über
-- die Frontkamera ihr Gesicht. Die Erkennung läuft auf dem Gerät (public/gesicht/, MediaPipe), nur der erkannte
-- Ausdruck geht als Nachricht an die Edge Function `kater`. Keine Tabelle. Eingeschaltet erst mit Einwilligung der
-- Person (profile_settings.funktionen › faceOn).
-- Läuft auch mehrfach ohne Fehler.

-- 1. Feature-Freischaltung (20261110001100): für alle an (AGENTS.md: nichts ist von Anfang an aus)
insert into public.features (key, name, description, default_on, note) values
  ('gesicht', 'Gesicht zeigen', 'Kamera im Gespräch mit dem Kater: Erkennung auf dem Gerät, nur der Ausdruck geht an das Modell. Die Person schaltet es selbst ein', true,
   'Für alle (Maria Arkadieff, 2026-12-22)')
on conflict (key) do update set name = excluded.name, description = excluded.description;

-- 2. Notaus (20261207000100): Häkchen bei gesicht blendet den Knopf in der App aus (src/data/faceLook.ts fragt
--    public.notaus_aus('gesicht')). Keine Pfade: Die Funktion stellt keine Anfrage an die Datenbank.
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('gesicht', 'Gesicht zeigen', 'Kamera in der Eingabe an den Kater auf „Auf eine Frotzerei“; Häkchen blendet sie in der App aus', '{}')
  on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung, pfade = excluded.pfade;
end;
$$;
