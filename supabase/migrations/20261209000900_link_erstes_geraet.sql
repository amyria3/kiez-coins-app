-- Link zur Digitalen Visitenkarte: Alles zeigt er nur dem ersten Gerät, das ihn öffnet (Maria Arkadieff, 09.12.2026).
-- Baut auf 20261209000500 (Link dauerhaft, 2 Stunden alles) und 20261209000700 (Hinweis bei altem Link) auf.
--
-- Maria: „wir nähern uns dem wofür es gedacht war: persönliche Weitergabe meinerseits als Folge von Kontakt oder von
-- mir ausgehend“. Bis hier zeigte ein frischer Link jedem, der ihn hatte, 2 Stunden lang alles, auch weitergeleitet.
-- Ab hier:
-- 1. Das erste Gerät, das den Link öffnet, sieht in den 2 Stunden alles. Jedes andere Gerät sieht die Karte ohne
--    ausgeblendete Angaben, wie nach den 2 Stunden. Gerät heißt: eine zufällige Kennung, die die Datenbank beim ersten
--    Öffnen erzeugt und die App im Browser bzw. auf dem Handy behält. In card_share_links steht nur ihre Prüfsumme.
-- 2. Rollen bleiben (team_card_sees_all, 20261209000500): Wer angemeldet ist und die Karte aus seiner Rolle ganz sieht,
--    bindet den Link nicht. Probiert die Person ihren Link selbst aus, bleibt er für die andere Person frei.
-- 3. Ohne Kennung (Linkvorschauen von WhatsApp und Co. über api/s.mjs, Kontaktdatei vom Server, ältere App) gibt es
--    die Karte ohne ausgeblendete Angaben, und nichts wird gebunden.
-- 4. Weitergeben durch andere (Maria, 09.12.2026: „das sollte die Karte OHNE die ausgeblendeten Daten weitergeben, also
--    wie der abgelaufene Link halt“): public_team_card_weitergabe liefert die Personenkarte für die Kontaktdatei immer
--    ohne Ausgeblendetes, auch Mitgliedern der Gruppe.
-- 5. card_link_fresh (20261209000700) geht in card_link_open auf. Sie bindet beim ersten Öffnen und sagt dem Gerät
--    nur, ob es alles sieht ('alles'), ob der Link älter als 2 Stunden ist ('abgelaufen') oder schon auf einem anderen
--    Gerät geöffnet wurde ('anderes_geraet'). Ob die Karte etwas ausblendet, sagt sie nicht.

alter table public.card_share_links
  add column if not exists device_hash text,
  add column if not exists opened_at timestamptz;

-- Prüfsumme einer Gerätekennung; andere Formen gelten als keine Kennung
create or replace function public.card_device_hash(p_device text)
returns text language sql immutable set search_path = '' as $$
  select case when p_device ~ '^[0-9a-f]{64}$' then encode(sha256(convert_to(p_device, 'UTF8')), 'hex') end;
$$;
revoke all on function public.card_device_hash(text) from public, anon, authenticated;

-- Zeigt der Link diesem Gerät alles? Nur in den 2 Stunden und nur dem Gerät, das ihn zuerst geöffnet hat.
create or replace function public.card_link_full(p_link public.card_share_links, p_device text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_link.expires_at > now() and p_link.device_hash = public.card_device_hash(p_device), false);
$$;
revoke all on function public.card_link_full(public.card_share_links, text) from public, anon, authenticated;

-- Sieht die angemeldete Person die Karte hinter dem Link aus ihrer Rolle ganz? Personenkarte: team_card_sees_all.
-- Schaufenster: wer den Link erzeugt hat oder Mitglied der Gruppe des Schaufensters ist.
create or replace function public.card_link_sees_all(p_link public.card_share_links)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
    p_link.owner_id = (select auth.uid())
    or exists (select 1 from public.team_cards c where c.id = p_link.team_card_id and public.team_card_sees_all(c))
    or exists (
      select 1 from public.showcases s join public.group_members m on m.group_id = s.group_id
       where s.id = p_link.showcase_id and m.user_id = (select auth.uid())
    )
  );
$$;
revoke all on function public.card_link_sees_all(public.card_share_links) from public, anon, authenticated;

-- Personenkarte über den Link. Ausgeblendetes nur für das erste Gerät in den 2 Stunden (card_link_full) oder aus der
-- Rolle heraus (team_card_sees_all). Sonst wie 20261209000500. Neue Signatur, deshalb erst die alte entfernen.
drop function if exists public.public_team_card(text);
create or replace function public.public_team_card(p_key text, p_device text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when l.token is not null and c.enabled
         and (c.showcase_id is null or (s.visibility in ('public', 'invite') and public.showcase_online(s.id)))
         and (c.group_id is null or exists (select 1 from public.groups g where g.id = c.group_id and g.visibility = 'invite'))
      then jsonb_build_object('card', jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'showcase_slug', coalesce(s.slug, target.slug), 'card_key', l.token,
        'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
        'email', case when public.card_link_full(l, p_device) or not ('email' = any (coalesce(c.hidden, '{}')))
                        or public.team_card_sees_all(c) then c.email end,
        'phone', case when public.card_link_full(l, p_device) or not ('phone' = any (coalesce(c.hidden, '{}')))
                        or public.team_card_sees_all(c) then c.phone end,
        'links', case when public.card_link_full(l, p_device) or public.team_card_sees_all(c) then to_jsonb(c.links)
                      else to_jsonb(array(select x from unnest(c.links) x where not (x = any (coalesce(c.hidden_links, '{}'))))) end))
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
revoke all on function public.public_team_card(text, text) from public;
grant execute on function public.public_team_card(text, text) to anon, authenticated, service_role;

-- Angaben nur für die Karte eines Schaufensters: nur für das erste Gerät in den 2 Stunden oder aus der Rolle heraus
drop function if exists public.showcase_card_fields(text, text);
create or replace function public.showcase_card_fields(p_slug text, p_key text, p_device text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email, 'phone', s.phone,
    'links', to_jsonb(s.links), 'website', s.website, 'card_key', l.token
  )
  from public.showcases s
  join public.card_share_links l on l.token = p_key
  where s.slug = lower(p_slug) and public.showcase_online(s.id)
    and s.visibility in ('public', 'invite') and s.card_enabled
    and (public.card_link_full(l, p_device) or public.card_link_sees_all(l))
    and (l.showcase_id = s.id or exists (
      select 1 from public.team_cards c where c.id = l.team_card_id and c.showcase_id = s.id and c.enabled
    ));
$$;
revoke all on function public.showcase_card_fields(text, text, text) from public;
grant execute on function public.showcase_card_fields(text, text, text) to anon, authenticated, service_role;

-- Öffnen: bindet einen frischen Link an das erste Gerät, das ihn öffnet, und sagt diesem Gerät, was es sieht. Ohne
-- Kennung erzeugt die Datenbank eine (gen_random_uuid, zweimal); die App behält sie und schickt sie danach mit.
-- null: unbekannter Link, alter 16-stelliger Schlüssel oder Karte nicht erreichbar.
create or replace function public.card_link_open(p_key text, p_device text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_link public.card_share_links;
  v_device text := case when p_device ~ '^[0-9a-f]{64}$' then p_device
                        else replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') end;
  v_state text;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into v_link from public.card_share_links where token = p_key for update;
  if not found then return null; end if;
  if v_link.team_card_id is not null and not coalesce(public.public_team_card(p_key) ? 'card', false) then return null; end if;
  if v_link.showcase_id is not null and not exists (
    select 1 from public.showcases s
     where s.id = v_link.showcase_id and s.card_enabled
       and s.visibility in ('public', 'invite') and public.showcase_online(s.id)
  ) then return null; end if;

  if public.card_link_sees_all(v_link) then
    v_state := 'alles';
  elsif v_link.expires_at <= now() then
    v_state := 'abgelaufen';
  elsif v_link.device_hash is null then
    update public.card_share_links set device_hash = public.card_device_hash(v_device), opened_at = now()
     where token = p_key;
    v_state := 'alles';
  elsif v_link.device_hash = public.card_device_hash(v_device) then
    v_state := 'alles';
  else
    v_state := 'anderes_geraet';
  end if;
  return jsonb_build_object('state', v_state, 'device', v_device);
end;
$$;
revoke all on function public.card_link_open(text, text) from public;
grant execute on function public.card_link_open(text, text) to anon, authenticated;

-- Kontaktdatei zum Weitergeben durch andere: die Personenkarte ohne ausgeblendete Angaben, für alle gleich
create or replace function public.public_team_card_weitergabe(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
    'email', case when not ('email' = any (coalesce(c.hidden, '{}'))) then c.email end,
    'phone', case when not ('phone' = any (coalesce(c.hidden, '{}'))) then c.phone end,
    'links', to_jsonb(array(select x from unnest(c.links) x where not (x = any (coalesce(c.hidden_links, '{}')))))
  )
  from public.card_share_links l
  join public.team_cards c on c.id = l.team_card_id
  where p_key ~ '^[0-9a-f]{64}$' and l.token = p_key
    and coalesce(public.public_team_card(p_key) ? 'card', false);
$$;
revoke all on function public.public_team_card_weitergabe(text) from public;
grant execute on function public.public_team_card_weitergabe(text) to anon, authenticated;

-- Hinweis bei altem Link: steckt jetzt in card_link_open
drop function if exists public.card_link_fresh(text);

-- Notaus: alles unter „Teilen-Links und Kartenschlüssel“
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  update public.notaus
     set pfade = array(
       select distinct p from unnest(pfade || array['/rpc/card_link_open', '/rpc/public_team_card_weitergabe']) p
        where p <> '/rpc/card_link_fresh' order by 1)
   where key = 'teilen_links';
end $$;
