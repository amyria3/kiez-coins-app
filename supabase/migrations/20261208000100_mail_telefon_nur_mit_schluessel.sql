-- Mail und Telefon einer Digitalen Visitenkarte nur noch mit Schlüssel (Daria, 08.12.2026: eine KI fand ihre Mail
-- und Telefonnummer über app.kiezcoins.de). Bisher gab public_person_card_open beides jedem ohne Anmeldung heraus,
-- sobald die Angabe nicht ausgeblendet war; #876 schützte nur vor Suchmaschinen, #877 nur den Bildschirm.
-- Jetzt: Mail und Telefon gibt es nur über den Link zur Digitalen Visitenkarte oder den QR-Code (public_team_card,
-- showcase_card_by_key), für die Person selbst und für Mitglieder der Gruppe, wenn sie es eingeschaltet hat.

-- 1. Die offene Abfrage nennt Mail und Telefon nie mehr Fremden
create or replace function public.public_person_card_open(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'slug', c.slug, 'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
    'email', case when c.user_id = auth.uid() or ('email' = any (c.group_shown) and m.member) then c.email end,
    'phone', case when c.user_id = auth.uid() or ('phone' = any (c.group_shown) and m.member) then c.phone end,
    'links', to_jsonb(array(select l from unnest(c.links) l where not (l = any (c.hidden_links)))),
    'showcase_slug', s.slug, 'showcase_name', s.name)
  from public.team_cards c
  left join public.showcases s on s.id = c.showcase_id
  cross join lateral (select c.showcase_id is not null and public.is_showcase_member(c.showcase_id) as member) m
  where p_slug ~ '^[a-z0-9-]{2,60}$' and c.slug = p_slug
    and (public.person_card_findable(c) or (m.member and c.user_id is not null and c.enabled))
  order by c.created_at
  limit 1;
$$;
revoke all on function public.public_person_card_open(text) from public;
grant execute on function public.public_person_card_open(text) to anon, authenticated;

-- 2. Mail und Telefon gelten auf jeder Karte als ausgeblendet, auch auf neuen
alter table public.team_cards alter column hidden set default '{email,phone}';
update public.team_cards
   set hidden = array(select distinct f from unnest(hidden || '{email,phone}'::text[]) f)
 where not (hidden @> '{email,phone}');

-- 3. Neue Schaufenster: Adresse, Mail und Telefon ausgeblendet, Suchmaschinen aus
alter table public.showcases alter column card_only set default '{address,email,phone}';
alter table public.showcases alter column search_listing set default false;

-- 4. Notaus: die offene Karte gehört zu „Öffentliche Visitenkarten“, der Schlüssel-Weg zu „Teilen-Links“
update public.notaus
   set pfade = array(select distinct p from unnest(pfade || '{/rpc/public_person_card_open}'::text[]) p)
 where key = 'visitenkarte_oeffentlich';
update public.notaus
   set pfade = array(select distinct p from unnest(array_remove(pfade, '/rpc/public_person_card_open') || '{/rpc/public_team_card}'::text[]) p)
 where key = 'teilen_links';
