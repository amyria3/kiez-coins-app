-- Angaben „Nur sichtbar für Dein Team und Deine Follower:innen“ (Daria, 2026-12-01: „Optionen sind ‚Für alle
-- sichtbar, auch im Web‘ und ‚Nur sichtbar für …‘. Die Weitergabe der Visitenkarte ist ne andere Nummer“).
--
-- Baut auf 20261201000700_nur_visitenkarte auf. Die Spalten bleiben (card_only, card_only_links): Sie nennen jetzt die
-- Angaben, bei denen der Schalter „Für alle sichtbar, auch im Web“ aus ist. Neu ist, wer sie dann sieht:
-- * vorher: nur das Team (und wer die Visitenkarte mit Schlüssel öffnet),
-- * jetzt: Team und Follower:innen, also wer dem Schaufenster folgt (showcase_follows) oder bei „Auf Anfrage“
--   angenommen ist (showcase_guests, status 'accepted'). Dasselbe Wort wie im Hinweis zu „Auf Anfrage“.
-- Die Visitenkarte mit Schlüssel zeigt weiter alles. Web und Suchmaschinen (public_showcase) bekommen die Angaben nicht.
-- Die Wahl selbst (card_only, card_only_links, card_key) bekommt weiter nur das Team.
--
-- Das Skript läuft auch ein zweites Mal ohne Fehler.

-- Team oder Follower:in des Schaufensters
create or replace function public.is_showcase_follower(p_showcase uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_showcase_member(p_showcase)
      or exists (select 1 from public.showcase_follows f where f.showcase_id = p_showcase and f.user_id = (select auth.uid()))
      or exists (
        select 1 from public.showcase_guests g
         where g.showcase_id = p_showcase and g.user_id = (select auth.uid()) and g.status = 'accepted'
      );
$$;
revoke all on function public.is_showcase_follower(uuid) from public, anon;
grant execute on function public.is_showcase_follower(uuid) to authenticated;

create or replace function public.showcase_private(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when public.is_showcase_member(s.id) then public.showcase_private_full(s.id) || jsonb_build_object(
      'card_only', to_jsonb(s.card_only), 'card_only_links', to_jsonb(s.card_only_links), 'card_key', s.card_key)
    when public.is_showcase_follower(s.id) then public.showcase_private_full(s.id)
    else public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links)
  end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_private(uuid) from public, anon;
grant execute on function public.showcase_private(uuid) to authenticated;

create or replace function public.showcase_details(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when public.is_showcase_follower(s.id) then public.showcase_details_full(s.id)
    else public.showcase_card_strip(public.showcase_details_full(s.id), s.card_only, s.card_only_links)
  end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_details(uuid) from public, anon;
grant execute on function public.showcase_details(uuid) to authenticated;

-- Suche: Punkt auf der Karte für Team und Follower:innen auch dann, wenn die Adresse nicht für alle sichtbar ist
create or replace function public.schaufenster_suche(p_query text, p_limit int default 50)
returns table (id uuid, name text, slug text, logo_path text, kiez text, about text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  with q as (
    select '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select s.id, s.name, s.slug, s.logo_path, s.kiez, s.about,
         case when public.can_see_showcase(s.id) and (not ('address' = any(s.card_only)) or public.is_showcase_follower(s.id)) then s.lat::double precision end,
         case when public.can_see_showcase(s.id) and (not ('address' = any(s.card_only)) or public.is_showcase_follower(s.id)) then s.lng::double precision end
    from public.showcases s, q
   where (select auth.uid()) is not null
     and char_length(btrim(coalesce(p_query, ''))) >= 2
     and public.gruppen_feature('schaufenster', s.group_id)
     and (s.name ilike q.pattern or s.kiez ilike q.pattern or s.about ilike q.pattern)
   order by lower(s.name)
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.schaufenster_suche(text, int) from public, anon;
grant execute on function public.schaufenster_suche(text, int) to authenticated;
