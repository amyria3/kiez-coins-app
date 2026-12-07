-- Digitale Visitenkarte bei „Etwas exklusiver“ teilen (Daria, 07.12.2026, Entscheidung „Ja, 24 Std. alles“): Wer den
-- Link oder QR-Code zur Karte eines Schaufensters auf „Etwas exklusiver“ (visibility 'invite') bekommt, sieht 24 Stunden
-- lang alles, auch Ausgeblendetes. Regeldokument S12 (Karte gibt es außer bei „Konspirativ“) und K4 (ihr Link zeigt
-- alles). Bisher ließ die Datenbank Teilen-Links nur bei „Demokratisch“ zu. „Konspirativ“ ('hidden') bleibt ohne Karte.
-- Ohne gültigen Schlüssel zeigt nichts davon etwas: Das Schaufenster selbst bleibt für Fremde verborgen.

-- Teilen-Link anlegen: auch bei „Etwas exklusiver“
create or replace function public.create_card_share_link(p_card uuid default null, p_showcase uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := (select auth.uid());
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires timestamptz := now() + interval '24 hours';
begin
  if v_owner is null or num_nonnulls(p_card, p_showcase) <> 1 then
    raise exception 'Melde Dich an und wähle genau eine Karte.' using errcode = 'P0001';
  end if;
  if p_card is not null then
    if not exists (
      select 1 from public.team_cards c
       where c.id = p_card and c.user_id = v_owner and c.enabled
         and (c.showcase_id is null or exists (
           select 1 from public.showcases s where s.id = c.showcase_id
             and s.visibility in ('public', 'invite') and public.showcase_online(s.id)
         ))
    ) then
      raise exception 'Diese Karte kannst nur Du teilen, solange sie aktiv ist.' using errcode = 'P0001';
    end if;
    insert into public.card_share_links(token, team_card_id, owner_id, expires_at)
      values (v_token, p_card, v_owner, v_expires);
  else
    if not exists (
      select 1 from public.showcases s join public.groups g on g.id = s.group_id
       where s.id = p_showcase and g.founder_id = v_owner and s.card_enabled
         and s.visibility in ('public', 'invite') and public.showcase_online(s.id)
    ) then
      raise exception 'Nur die Eigentümerin kann diese Karte teilen.' using errcode = 'P0001';
    end if;
    insert into public.card_share_links(token, showcase_id, owner_id, expires_at)
      values (v_token, p_showcase, v_owner, v_expires);
  end if;
  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end;
$$;

-- Personenkarte über den Schlüssel: auch mit Bezug zu einem Schaufenster auf „Etwas exklusiver“
create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when l.token is not null and l.expires_at > now() and c.enabled
         and (c.showcase_id is null or (s.visibility in ('public', 'invite') and public.showcase_online(s.id)))
      then jsonb_build_object('card', jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'showcase_slug', coalesce(s.slug, target.slug), 'card_key', l.token,
        'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
        'email', c.email, 'phone', c.phone, 'links', to_jsonb(c.links)))
    when c.id is not null or target.id is not null then jsonb_build_object(
      'expired', true, 'public_slug', coalesce(c.slug, target.slug), 'showcase_slug', coalesce(s.slug, target.slug))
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

-- Ausgeblendete Angaben über den Schlüssel: auch bei „Etwas exklusiver“
create or replace function public.showcase_card_fields(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email, 'phone', s.phone,
    'links', to_jsonb(s.links), 'website', s.website, 'card_key', l.token
  )
  from public.showcases s
  join public.card_share_links l on l.token = p_key and l.expires_at > now()
  where s.slug = lower(p_slug) and public.showcase_online(s.id)
    and s.visibility in ('public', 'invite') and s.card_enabled
    and (l.showcase_id = s.id or exists (
      select 1 from public.team_cards c where c.id = l.team_card_id and c.showcase_id = s.id and c.enabled
    ));
$$;

-- Rahmen der Karte (Name, Logo, Services …) bei „Etwas exklusiver“: public_showcase gibt Fremden hier nichts, deshalb
-- dieselben Felder ohne Posts und Termine, nur mit gültigem Schlüssel
create or replace function public.showcase_card_by_key(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.showcase_card_strip(jsonb_build_object(
      'id', s.id, 'name', s.name, 'slug', s.slug, 'logo_path', s.logo_path, 'cover_path', s.cover_path,
      'about', s.about, 'kiez', s.kiez, 'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email,
      'phone', s.phone, 'website', s.website, 'links', to_jsonb(s.links), 'booking_url', s.booking_url,
      'calendar_feed', false, 'search_listing', false, 'payment_links', s.payment_links, 'services', s.services,
      'services_collapsed', s.services_collapsed, 'bg_color', s.bg_color, 'opening_hours', s.opening_hours,
      'imprint', s.imprint, 'terms', s.terms, 'entries', '[]'::jsonb
    ), s.card_only, s.card_only_links)
    || jsonb_build_object('contact_mail', nullif(btrim(coalesce(s.email, '')), '') is not null, 'card_enabled', s.card_enabled)
  from public.showcases s
  join public.card_share_links l on l.token = p_key and l.expires_at > now()
  where s.slug = lower(p_slug) and s.visibility in ('public', 'invite') and public.showcase_online(s.id) and s.card_enabled
    and (l.showcase_id = s.id or exists (
      select 1 from public.team_cards c where c.id = l.team_card_id and c.showcase_id = s.id and c.enabled
    ));
$$;
revoke all on function public.showcase_card_by_key(text, text) from public;
grant execute on function public.showcase_card_by_key(text, text) to anon, authenticated;

-- Notaus (Migration 20261207000100): hängt an denselben Schaltern wie die übrigen Kartenabfragen
do $$
begin
  if to_regclass('public.notaus') is not null then
    update public.notaus set pfade = array_append(pfade, '/rpc/showcase_card_by_key')
     where key in ('teilen_links', 'schaufenster_oeffentlich')
       and not ('/rpc/showcase_card_by_key' = any (pfade));
  end if;
end $$;
