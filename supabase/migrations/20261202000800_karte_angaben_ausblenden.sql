-- Angaben der Visitenkarte für die Öffentlichkeit ausblenden (Daria, 02.12.2026, Regel-Dokument V11a, V11b, O4,
-- https://claude.ai/artifact/QXKxLFGd895pM2iSosqAtu).
--
-- * Mail, Telefon und jeder eigene Link lassen sich einzeln ausblenden. Name, Rolle und Foto stehen immer da.
-- * Ausgeblendet heißt: Wer die Karte findet, ohne einen Teilen-Link zu haben, sieht die Angabe nicht. Der Link mit
--   Schlüssel (QR-Code, NFC, geteilter Link, Mail) zeigt alles (K4). public_team_card bleibt deshalb wie sie ist.
-- * Gespeichert: `hidden` mit 'email' und/oder 'phone', `hidden_links` mit den ausgeblendeten Links selbst (nicht
--   ihrer Stelle, damit Umsortieren nichts verschiebt).
--
-- Voraussetzung: 20261202000300. Läuft auch ein zweites Mal ohne Fehler.

alter table public.team_cards add column if not exists hidden text[] not null default '{}';
alter table public.team_cards add column if not exists hidden_links text[] not null default '{}';
alter table public.team_cards drop constraint if exists team_cards_hidden_check;
alter table public.team_cards add constraint team_cards_hidden_check check (hidden <@ array['email', 'phone']::text[]);

-- Nur die eigene Karte. Unbekannte Angaben und Links, die nicht (mehr) auf der Karte stehen, fallen weg.
create or replace function public.set_person_card_hidden(p_card uuid, p_hidden text[], p_hidden_links text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.team_cards;
begin
  update public.team_cards c set
    hidden = array(select distinct h from unnest(coalesce(p_hidden, '{}')) h where h in ('email', 'phone')),
    hidden_links = array(select distinct l from unnest(coalesce(p_hidden_links, '{}')) l where l = any (c.links)),
    updated_at = now()
   where c.id = p_card and c.user_id = (select auth.uid())
  returning * into v_row;
  if not found then
    raise exception 'Diese Karte gibt es nicht mehr. Lade die Seite neu, dann siehst Du Deine Karten.' using errcode = 'P0001', hint = 'no_card';
  end if;
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.set_person_card_hidden(uuid, text[], text[]) from public, anon;
grant execute on function public.set_person_card_hidden(uuid, text[], text[]) to authenticated;

-- Auffindbar (Daria, 02.12.2026, V11: „bei Google auffindbar und im Feed, wie Schaufenster“) ------------------------
-- Dieselben Bedingungen wie public_team_card: eingeschaltet, Gruppe nicht konspirativ, ein Schaufenster als Rahmen nur
-- „Demokratisch“ und online. Gefunden heißt ohne Schlüssel, also ohne die ausgeblendeten Angaben (V11a).

create or replace function public.person_card_findable(c public.team_cards)
returns boolean language sql stable security definer set search_path = '' as $$
  select c.user_id is not null and c.enabled
     and (c.group_id is null or exists (select 1 from public.groups g where g.id = c.group_id and g.visibility = 'invite'))
     and (c.showcase_id is null or exists (
       select 1 from public.showcases s where s.id = c.showcase_id and s.visibility = 'public' and public.showcase_online(s.id)));
$$;
revoke all on function public.person_card_findable(public.team_cards) from public, anon, authenticated;

-- Die öffentliche Seite einer Karte (kiezcoins.de/karte/<kurzname>), auch ohne Anmeldung
create or replace function public.public_person_card_open(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'slug', c.slug, 'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
    'email', case when 'email' = any (c.hidden) then null else c.email end,
    'phone', case when 'phone' = any (c.hidden) then null else c.phone end,
    'links', to_jsonb(array(select l from unnest(c.links) l where not (l = any (c.hidden_links)))),
    'showcase_slug', s.slug, 'showcase_name', s.name)
  from public.team_cards c
  left join public.showcases s on s.id = c.showcase_id
  where p_slug ~ '^[a-z0-9-]{2,60}$' and c.slug = p_slug
    and public.person_card_findable(c)
  order by c.created_at
  limit 1;
$$;
revoke all on function public.public_person_card_open(text) from public;
grant execute on function public.public_person_card_open(text) to anon, authenticated;

-- Suche im Feed, wie schaufenster_suche: Name und Rolle
create or replace function public.visitenkarte_suche(p_query text, p_limit integer default 50)
returns table (id uuid, slug text, name text, role text, photo_path text, showcase_name text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.role, c.photo_path, s.name
    from public.team_cards c
    left join public.showcases s on s.id = c.showcase_id
   where char_length(btrim(coalesce(p_query, ''))) >= 2
     and (c.name ilike '%' || btrim(p_query) || '%' or c.role ilike '%' || btrim(p_query) || '%')
     and public.person_card_findable(c)
   order by c.name
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.visitenkarte_suche(text, integer) from public, anon;
grant execute on function public.visitenkarte_suche(text, integer) to authenticated;

-- Für die Sitemap (api/sitemap.mjs)
create or replace function public.public_person_card_slugs()
returns table (slug text, lastmod timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.slug, c.updated_at from public.team_cards c where public.person_card_findable(c) order by c.updated_at desc limit 5000;
$$;
revoke all on function public.public_person_card_slugs() from public;
grant execute on function public.public_person_card_slugs() to anon, authenticated;
