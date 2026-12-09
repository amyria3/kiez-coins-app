-- Notaus: keine eigene Zeile mehr für Visitenkarten, nichts bleibt ungeschützt (Migration 20261209000600)
begin;
do $$ begin
  if exists (select 1 from public.notaus where key = 'visitenkarte_oeffentlich') then
    raise exception 'FAIL: Zeile visitenkarte_oeffentlich gibt es noch';
  end if;
  if not (select pfade @> '{/rpc/public_team_card}' from public.notaus where key = 'teilen_links') then
    raise exception 'FAIL: public_team_card ist nicht mehr gesperrt';
  end if;
  if not (select pfade @> '{/rpc/public_index_erlaubt,/rpc/public_index_angaben}' from public.notaus where key = 'schaufenster_oeffentlich') then
    raise exception 'FAIL: Suchmaschinen-Abfragen sind nicht mehr gesperrt';
  end if;
end $$;
select 'notaus_karte_eine_zeile: alles in Ordnung' as ergebnis;
rollback;
