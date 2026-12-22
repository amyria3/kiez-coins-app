-- Notaus für die KI-Schnittstelle (Prüfung nach dem Eintrag ins MCP-Verzeichnis, 22.12.2026).
-- Häkchen bei `ki` in public.notaus sperrt die Edge Function `ki` sofort für alle (503), ohne neues Ausrollen.
-- Die App selbst bleibt unberührt; Weiterposten hat seinen eigenen Schalter `weiterposten`.
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('ki', 'KI-Schnittstelle', 'Eigene KI der Mitglieder (Claude, ChatGPT) über den Connector KiezCoins (Edge Function ki)', '{}')
  on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung, pfade = excluded.pfade;
end;
$$;
