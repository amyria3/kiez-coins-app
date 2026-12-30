-- Notaus für „Mit Claude probieren“ im Kalender (Seite „Aus einer Nachricht“, Edge Function `nachricht`).
-- Die Function fragt `notaus_aus('nachricht_ki')` vor jedem Aufruf bei Anthropic; ohne Zeile ließ sie sich nicht
-- abschalten (Fund 2026-12-30). Häkchen sperrt nur das Auswerten durch Claude (503), das Lesen auf dem Gerät bleibt.
-- Rein ergänzend.
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('nachricht_ki', 'Termine aus Nachrichten mit Claude', 'Knopf „Mit Claude probieren“ im Kalender: Nachrichten gehen zum Auswerten an Anthropic (Edge Function nachricht). Das Lesen auf dem Gerät bleibt.', '{}')
  on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung, pfade = excluded.pfade;
end;
$$;
