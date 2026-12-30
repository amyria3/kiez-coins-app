-- Notaus für „Dauer mit Claude schätzen“ im Kalender (Edge Function `dauer`, Maria Arkadieff, 2026-12-30). Die Function
-- fragt `notaus_aus('dauer_ki')` vor jedem Aufruf bei Anthropic. Häkchen sperrt nur die Schätzung (503); das Formular
-- bleibt, die Dauer wählt die Person dann selbst. Rein ergänzend.
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('dauer_ki', 'Dauer mit Claude schätzen', 'Beim Anlegen einer Aufgabe geht ihr Titel an Anthropic, Claude schlägt eine Dauer vor (Edge Function dauer). Das Formular bleibt, die Dauer wählt die Person dann selbst.', '{}')
  on conflict (key) do nothing;
end;
$$;
