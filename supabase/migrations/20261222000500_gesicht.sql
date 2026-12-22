-- Stimmungsknopf „Schau mich an“ (Maria Arkadieff, 2026-12-22): Im „Moin! Wie geht’s?“ der Routine schaut der Kater
-- die Person über die Frontkamera an und sagt einen Satz zu dem, was ihr Gesicht sichtbar macht. Die Erkennung läuft
-- auf dem Gerät (public/gesicht/, MediaPipe), es gibt keine Tabelle und keine Anfrage an den Server.
-- Läuft auch mehrfach ohne Fehler.

-- 1. Feature-Freischaltung (20261110001100): für alle an (AGENTS.md: nichts ist von Anfang an aus)
insert into public.features (key, name, description, default_on, note) values
  ('gesicht', 'Schau mich an', 'Stimmungsknopf in der Routine: Der Kater schaut über die Kamera und sagt, was er sieht. Erkennung nur auf dem Gerät', true,
   'Für alle (Maria Arkadieff, 2026-12-22)')
on conflict (key) do nothing;

-- 2. Notaus (20261207000100): Häkchen bei gesicht blendet den Knopf in der App aus (src/data/faceLook.ts fragt
--    public.notaus_aus('gesicht')). Keine Pfade: Die Funktion stellt keine Anfrage an die Datenbank.
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('gesicht', 'Schau mich an', 'Kamera-Knopf im „Moin! Wie geht’s?“ der Routine; Häkchen blendet ihn in der App aus', '{}')
  on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung, pfade = excluded.pfade;
end;
$$;
