-- Digitale Visitenkarte nur per Link (Maria, 09.12.2026, Entscheidungszweig Z1, Regel K4): „Digitale Visitenkarte
-- ausschließlich per Link, und sicher. Es darf nicht passieren, dass Daten daraus irgendwo landen.“ V11 bis V11b
-- (Karte über Google und die Suche im Feed auffindbar, Migration 20261202000800) sind damit überholt.
--
-- Ohne gültigen Link (card_share_links, 24 Stunden) gibt die Datenbank von einer Personenkarte nichts mehr heraus:
-- 1. Die offene Karte über den Kurznamen, die Liste für die Sitemap und die Kartensuche gibt es nicht mehr.
-- 2. Ein abgelaufener oder alter Schlüssel sagt nur noch „abgelaufen“, ohne Kurznamen der Karte oder des Schaufensters.
-- 3. Suchmaschinen: Für Karten gibt es weder Freigabe noch reife Angaben.
-- Die Karte eines Schaufensters (/s/<kurzname>/visitenkarte) ist nicht Teil dieser Migration.

-- 1. Offene Karte, Sitemap und Suche entfernen. Die App fragt sie seit diesem Stand nicht mehr; ältere Fassungen der
-- App bekommen einen Fehler und zeigen dann keine Karte bzw. keinen Treffer.
drop function if exists public.public_person_card_open(text);
drop function if exists public.public_person_card_slugs();
drop function if exists public.visitenkarte_suche(text, integer);

-- 2. Personenkarte über den Schlüssel: Abgelaufen verrät nichts mehr über die Karte
create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when l.token is not null and l.expires_at > now() and c.enabled
         and (c.showcase_id is null or (s.visibility in ('public', 'invite') and public.showcase_online(s.id)))
      then jsonb_build_object('card', jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'showcase_slug', coalesce(s.slug, target.slug), 'card_key', l.token,
        'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
        'email', c.email, 'phone', c.phone, 'links', to_jsonb(c.links)))
    when c.id is not null or target.id is not null then jsonb_build_object('expired', true)
    else null
  end
  from (select p_key as token) input
  left join public.card_share_links l on l.token = input.token
  left join public.team_cards c on c.id = l.team_card_id or c.card_key = input.token
  left join public.showcases s on s.id = c.showcase_id
  left join public.showcases target on target.id = l.showcase_id
  where input.token ~ '^[0-9a-f]{16}$' or input.token ~ '^[0-9a-f]{64}$'
  limit 1;
$$;
revoke all on function public.public_team_card(text) from public;
grant execute on function public.public_team_card(text) to anon, authenticated;

-- 3. Suchmaschinen: nur noch Schaufenster
create or replace function public.public_index_erlaubt(p_art text, p_slug text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_art = 'schaufenster' and exists (
    select 1 from public.showcases s
     where s.slug = lower(p_slug) and s.visibility = 'public' and public.showcase_online(s.id) and s.search_listing
       and public.index_reif(s.public_since) and public.index_reif((s.index_since ->> 'google')::timestamptz));
$$;

create or replace function public.public_index_angaben(p_art text, p_slug text)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(e.key order by e.key), '{}')
    from public.showcases s
    cross join lateral jsonb_each_text(s.index_since) e
   where p_art = 'schaufenster' and s.slug = lower(p_slug) and s.visibility = 'public'
     and e.key <> 'google' and public.index_reif(e.value::timestamptz);
$$;

-- Notaus: entfernte Abfragen austragen, Beschreibung ohne kiezcoins.de/karte/…
do $$
begin
  if to_regclass('public.notaus') is not null then
    update public.notaus
       set pfade = array(select p from unnest(pfade) p
                          where p not in ('/rpc/public_person_card_open', '/rpc/public_person_card_slugs', '/rpc/visitenkarte_suche')),
           name = case when key = 'visitenkarte_oeffentlich' then 'Visitenkarten über ihren Link' else name end,
           beschreibung = case when key = 'visitenkarte_oeffentlich'
             then 'Digitale Visitenkarten von Personen über den Link zur Digitalen Visitenkarte oder den QR-Code öffnen'
             else beschreibung end
     where pfade && array['/rpc/public_person_card_open', '/rpc/public_person_card_slugs', '/rpc/visitenkarte_suche']
        or key = 'visitenkarte_oeffentlich';
  end if;
end $$;
