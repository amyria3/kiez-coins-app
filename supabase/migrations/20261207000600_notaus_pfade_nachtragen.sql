-- Notaus-Pfade nachtragen (07.12.2026): 20261207000200, 0300 und 0500 tragen ihre neuen Abfragen nur ein, wenn die
-- Tabelle notaus schon da ist. Live lief notaus erst danach. Läuft auch ein zweites Mal ohne Fehler.
do $$
declare
  p record;
begin
  if to_regclass('public.notaus') is null then return; end if;
  for p in select * from (values
      ('/rpc/public_index_erlaubt', array['visitenkarte_oeffentlich', 'schaufenster_oeffentlich']),
      ('/rpc/public_index_angaben', array['visitenkarte_oeffentlich', 'schaufenster_oeffentlich']),
      ('/rpc/showcase_card_by_key', array['teilen_links', 'schaufenster_oeffentlich'])
    ) v(pfad, schalter)
  loop
    update public.notaus set pfade = array_append(pfade, p.pfad)
     where key = any (p.schalter) and not (p.pfad = any (pfade));
  end loop;
end $$;
