-- Hinweis auf der Digitalen Visitenkarte, wenn ihr Link älter als 2 Stunden ist (Maria Arkadieff, 09.12.2026: „wenn
-- die Person eine Nummer erwartet hat und hier nicht sehen kann, dann sollte sie einen Hinweis bekommen, why“, „Daher
-- prüfe nur, ob der Link veraltet ist“). Die Abfrage sagt nur, ob der eigene Link noch in seinen 2 Stunden ist, nichts
-- darüber, ob die Karte etwas ausblendet. null: unbekannter oder alter 16-stelliger Schlüssel.

create or replace function public.card_link_fresh(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select l.expires_at > now() from public.card_share_links l where p_key ~ '^[0-9a-f]{64}$' and l.token = p_key;
$$;
revoke all on function public.card_link_fresh(text) from public;
grant execute on function public.card_link_fresh(text) to anon, authenticated;

-- Notaus: gehört zu „Teilen-Links und Kartenschlüssel“
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  update public.notaus
     set pfade = array(select distinct p from unnest(pfade || array['/rpc/card_link_fresh']) p order by 1)
   where key = 'teilen_links';
end $$;
