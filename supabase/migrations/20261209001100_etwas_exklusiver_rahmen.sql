-- „Etwas exklusiver“ ohne Schlüssel und Links des Teams (Maria Arkadieff, 2026-12-09, Funde 2 und 3 der Tafel „Wege
-- des Teilens“). Baut auf 20261209000900 (erstes Gerät) und 20261209001000 (Kontakt der Gründer:in) auf.
--
-- Fund 2: „Etwas exklusiver hat aber ja nie bedeutet, dass die Gruppe oder das Schaufenster nicht auffindbar sind, nur,
-- dass bestimmte Informationen oder Posts nur auf Anfrage für Follower zu sehen sind“ (Maria). Bisher gab die Datenbank
-- Gästen bei „Etwas exklusiver“ gar nichts heraus, weder die Seite noch die Karte ohne Schlüssel, und die Mail-Funktion
-- fand das Schaufenster nicht.
-- 1. showcase_frame: Gäste im Web sehen, was Angemeldete ohne Einladung sehen: Name, Logo, Kurztext und Kiez. Kein
--    Titelbild (liegt bei „Etwas exklusiver“ privat), keine Angaben, keine Posts, keine Termine. Google und andere
--    Suchmaschinen nehmen die Seite nicht auf (search_listing false; public_index_erlaubt gilt nur für „Demokratisch“).
--    public_showcase bleibt, wie es ist: Ältere Apps fragen mit Schlüssel weiter showcase_card_by_key.
--
-- Fund 3 (Maria: „Exakt, daher besser das Teilen der zensierten Karte“): Die Gründer:in teilt wie bisher, das erste
-- Gerät sieht 2 Std. lang alles. Alle anderen, die für das Schaufenster posten dürfen, bekommen einen Link, der nie
-- Ausgeblendetes zeigt. Bisher scheiterten ihre Knöpfe, weil nur die Gründer:in Links erzeugen durfte.
-- 2. card_share_links.ohne_ausgeblendetes: Der Link zeigt nie Ausgeblendetes, auch nicht dem ersten Gerät. Er gilt
--    zugleich sofort als älter als 2 Std. (expires_at = now()). So gibt auch keine Abfrage etwas heraus, die nur
--    expires_at prüft (Edge Function visitenkarte-mail).
-- 3. card_link_full prüft die neue Spalte, card_link_open meldet für solche Links 'ohne_ausgeblendetes' statt
--    'abgelaufen'. Die App zeigt dann keinen Hinweis auf einen alten Link.
-- 4. create_card_share_link: Gründer:in wie bisher, übriges Team (can_post_showcase) mit ohne_ausgeblendetes.
--
-- Gekoppelte Mail und Telefonnummer (Maria, 2026-12-09, zu Fund 5): Hat die Gründer:in dieselbe Angabe auf ihrer
-- Personenkarte ausgeblendet, bleibt sie seit 20261209001000 überall verborgen. Bei „Etwas exklusiver“ entscheidet für
-- angenommene Follower jetzt wieder der Schalter im Schaufenster („Angenommene Follower sehen die Nummer, wenn Schalter
-- an ist, aber eben auch im Web oder über den Link, wenn ich … eingeloggt bin“). Ohne Anmeldung bleibt sie verborgen.
-- 5. showcase_private: angenommene Follower bei „Etwas exklusiver“ ohne showcase_founder_hides.
-- 6. showcase_founder_hidden: sagt dem Team, welche Angaben gekoppelt sind, für den Satz unter dem Feld.
--
-- Druckbare Visitenkarte (Maria, 2026-12-09, „Wie Dein Teilen-Link“): derselbe Link wie beim Teilen. Für die
-- Gründer:in 2 Std. ab dem Erstellen des PDFs, für das übrige Team ohne Ausgeblendetes. Keine eigene Funktion.
--
-- Läuft mehrfach ohne Fehler.

-- 2. Links ohne Ausgeblendetes
alter table public.card_share_links
  add column if not exists ohne_ausgeblendetes boolean not null default false;

-- 3. Zeigt der Link diesem Gerät alles? Nie bei Links ohne Ausgeblendetes; sonst wie 20261209000900.
create or replace function public.card_link_full(p_link public.card_share_links, p_device text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(
    not p_link.ohne_ausgeblendetes
    and p_link.expires_at > now()
    and p_link.device_hash = public.card_device_hash(p_device),
    false);
$$;
revoke all on function public.card_link_full(public.card_share_links, text) from public, anon, authenticated;

-- Öffnen wie 20261209000900. Neu: Ein Link ohne Ausgeblendetes bindet kein Gerät und meldet 'ohne_ausgeblendetes'.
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
  elsif v_link.ohne_ausgeblendetes then
    v_state := 'ohne_ausgeblendetes';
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

-- 4. Neuer Link. Personenkarte wie 20261209000500 (nur die Person selbst). Schaufenster: Gründer:in mit 2 Std. für das
-- erste Gerät, übriges Team mit Postrecht ohne Ausgeblendetes.
create or replace function public.create_card_share_link(p_card uuid default null, p_showcase uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := (select auth.uid());
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires timestamptz := now() + interval '2 hours';
  v_founder boolean;
begin
  if v_owner is null or num_nonnulls(p_card, p_showcase) <> 1 then
    raise exception 'Melde Dich an und wähle genau eine Karte.' using errcode = 'P0001';
  end if;
  if p_card is not null then
    if not exists (
      select 1 from public.team_cards c
       where c.id = p_card and c.user_id = v_owner and c.enabled
         and (c.group_id is null or exists (select 1 from public.groups g where g.id = c.group_id and g.visibility = 'invite'))
         and (c.showcase_id is null or exists (
           select 1 from public.showcases s where s.id = c.showcase_id
             and s.visibility in ('public', 'invite') and public.showcase_online(s.id)
         ))
    ) then
      raise exception 'Diese Karte kannst nur Du teilen, solange sie aktiv ist.' using errcode = 'P0001';
    end if;
    insert into public.card_share_links(token, team_card_id, owner_id, expires_at)
      values (v_token, p_card, v_owner, v_expires);
    return jsonb_build_object('token', v_token, 'expires_at', v_expires, 'ohne_ausgeblendetes', false);
  end if;

  select g.founder_id = v_owner into v_founder
    from public.showcases s join public.groups g on g.id = s.group_id
   where s.id = p_showcase and s.card_enabled
     and s.visibility in ('public', 'invite') and public.showcase_online(s.id)
     and (g.founder_id = v_owner or public.can_post_showcase(s.id));
  if v_founder is null then
    raise exception 'Diese Karte kann nur das Team des Schaufensters teilen.' using errcode = 'P0001';
  end if;
  if not v_founder then v_expires := now(); end if;
  insert into public.card_share_links(token, showcase_id, owner_id, expires_at, ohne_ausgeblendetes)
    values (v_token, p_showcase, v_owner, v_expires, not v_founder);
  return jsonb_build_object('token', v_token, 'expires_at', v_expires, 'ohne_ausgeblendetes', not v_founder);
end;
$$;
revoke all on function public.create_card_share_link(uuid, uuid) from public, anon;
grant execute on function public.create_card_share_link(uuid, uuid) to authenticated;

-- 1. Rahmen eines Schaufensters auf „Etwas exklusiver“ für alle, auch ohne Anmeldung. Dieselben Schlüssel wie
-- public_showcase, damit Seite, Karte und Mail ihn wie ein Schaufenster lesen; `nur_rahmen` sagt, dass Angaben fehlen.
create or replace function public.showcase_frame(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'slug', s.slug, 'logo_path', s.logo_path, 'cover_path', null,
    'about', s.about, 'kiez', s.kiez, 'bg_color', s.bg_color, 'services_collapsed', false,
    'address', null, 'lat', null, 'lng', null, 'email', null, 'phone', null, 'website', null,
    'links', '[]'::jsonb, 'booking_url', null, 'calendar_feed', false, 'search_listing', false,
    'payment_links', '[]'::jsonb, 'services', null, 'opening_hours', null, 'imprint', null, 'terms', null,
    'seo_title', null, 'seo_description', null, 'entries', '[]'::jsonb,
    'contact_mail', false, 'card_enabled', s.card_enabled, 'nur_rahmen', true
  )
  from public.showcases s
  where s.slug = lower(p_slug) and s.visibility = 'invite' and public.showcase_online(s.id);
$$;
revoke all on function public.showcase_frame(text) from public;
grant execute on function public.showcase_frame(text) to anon, authenticated, service_role;

-- Notaus: Der Rahmen gehört zu „Öffentliche Schaufenster“
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  update public.notaus
     set pfade = array(select distinct p from unnest(pfade || array['/rpc/showcase_frame']) p order by 1)
   where key = 'schaufenster_oeffentlich';
end $$;

-- 5. Angaben für Angemeldete außerhalb der Gruppe, wie 20261209001000. Neu: Angenommene Follower bei „Etwas exklusiver“
-- sehen, was der Schalter im Schaufenster für sie freigibt, auch wenn die Gründer:in die Angabe auf ihrer Personenkarte
-- ausblendet. Alle anderen wie bisher.
create or replace function public.showcase_private(p_showcase uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if public.is_showcase_member(p_showcase) then
    select public.showcase_private_full(s.id) || jsonb_build_object(
             'card_only', to_jsonb(s.card_only), 'card_only_links', to_jsonb(s.card_only_links), 'card_key', s.card_key)
      into v from public.showcases s where s.id = p_showcase;
    return v;
  end if;
  perform public.notaus_halt('schaufenster_oeffentlich');
  select case
           when s.visibility = 'invite' and exists (
             select 1 from public.showcase_guests gu
              where gu.showcase_id = s.id and gu.user_id = (select auth.uid()) and gu.status = 'accepted')
             then public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links)
           else public.showcase_founder_hides(s.id, public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links))
         end
    into v from public.showcases s where s.id = p_showcase;
  return v;
end;
$$;

-- 6. Welche Angaben des Schaufensters die Gründer:in auf ihrer Personenkarte ausgeblendet hat ('email', 'phone'). Nur
-- für Mitglieder der Gruppe, sonst null.
create or replace function public.showcase_founder_hidden(p_showcase uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select array_remove(array[
           case when nullif(btrim(coalesce(s.email, '')), '') is not null and h ->> 'email' is null then 'email' end,
           case when nullif(btrim(coalesce(s.phone, '')), '') is not null and h ->> 'phone' is null then 'phone' end
         ], null)
  from public.showcases s
  cross join lateral (select public.showcase_founder_hides(s.id, jsonb_build_object('email', s.email, 'phone', s.phone)) as h) x
  where s.id = p_showcase and public.is_showcase_member(s.id);
$$;
revoke all on function public.showcase_founder_hidden(uuid) from public, anon;
grant execute on function public.showcase_founder_hidden(uuid) to authenticated;
