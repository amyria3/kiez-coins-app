-- Notaus: Zeile „Visitenkarten über ihren Link“ entfällt (Maria Arkadieff, 2026-12-09).
-- Seit 20261209000300 ist eine Digitale Visitenkarte nur über ihren Link erreichbar. Die Zeile sperrte
-- danach nur noch Doppeltes: public_team_card steht auch bei „Teilen-Links und Kartenschlüssel“,
-- public_index_erlaubt und public_index_angaben auch bei „Öffentliche Schaufenster“ (für Karten sagen sie
-- ohnehin immer nein). Regel: Ein Häkchen sperrt genau das, was seine Beschreibung sagt.

do $$
begin
  if to_regclass('public.notaus') is null then return; end if;

  -- Nichts darf ungeschützt bleiben: Pfade sicherstellen, bevor die Zeile geht
  update public.notaus
     set pfade = array(select distinct p from unnest(pfade || array['/rpc/public_team_card']) p order by 1)
   where key = 'teilen_links';
  update public.notaus
     set pfade = array(select distinct p from unnest(pfade || array['/rpc/public_index_erlaubt', '/rpc/public_index_angaben']) p order by 1)
   where key = 'schaufenster_oeffentlich';

  -- War das Häkchen gesetzt, bleibt die Karte gesperrt: dann auf teilen_links übertragen
  update public.notaus set abgeschaltet = true
   where key = 'teilen_links'
     and exists (select 1 from public.notaus where key = 'visitenkarte_oeffentlich' and abgeschaltet);

  delete from public.notaus where key = 'visitenkarte_oeffentlich';
end $$;
