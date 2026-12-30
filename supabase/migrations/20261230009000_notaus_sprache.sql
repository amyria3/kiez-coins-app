-- Notaus für das Deuten gesprochener Sätze durch Claude im Kalender (Edge Function `sprache`, Maria Arkadieff,
-- 2026-12-30). Die Function fragt `notaus_aus('sprache_ki')` vor jedem Aufruf bei Anthropic. Häkchen sperrt nur das
-- Deuten durch Claude (503); feste Sätze und Apples Modell auf dem Gerät bleiben. Rein ergänzend.
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('sprache_ki', 'Sprechen im Kalender mit Claude', 'Freie Sätze und Korrekturen beim Sprechen im Kalender gehen zum Deuten an Anthropic (Edge Function sprache). Feste Sätze und Apples Modell auf dem Gerät bleiben.', '{}')
  on conflict (key) do nothing;
end;
$$;
