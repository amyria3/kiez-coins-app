-- Ausgeblendete Mail und Telefonnummer der Gründer:in bleiben überall verborgen (Maria Arkadieff, 2026-12-09, Fund 5
-- der Tafel „Wege des Teilens“). Die Regel aus 20261203000300 galt bisher nur in public_showcase (Web für Gäste). Jetzt
-- gilt sie auch in showcase_private (App, Angemeldete außerhalb der Gruppe, etwa angenommene Follower) und in
-- showcase_card_by_key (Karte über den Link zur Digitalen Visitenkarte, Grundlage ohne ausgeblendete Angaben).
-- Unverändert: Mitglieder der Gruppe sehen alles; showcase_card_fields gibt dem ersten Gerät in den 2 Std. und den
-- Rollen weiter alles (20261209000900). public_showcase bleibt, wie es ist; showcase_founder_hides prüft dasselbe.
-- Voraussetzung: 20261203000300, 20261209000900. Läuft mehrfach ohne Fehler.

-- Setzt email und phone in p auf null, wenn die Gründer:in dieselbe Angabe auf ihrer Personenkarte ausgeblendet hat.
-- Nur Schlüssel, die p schon hat, werden überschrieben.
create or replace function public.showcase_founder_hides(p_showcase uuid, p jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (
    select s.id, s.group_id, s.card_key from public.showcases s where s.id = p_showcase
  ),
  h as (
    select
      exists (
        select 1
          from public.groups g
          join public.team_cards c on c.user_id = g.founder_id
         where g.id = s.group_id
           and 'email' = any (c.hidden)
           and (
             c.card_key = s.card_key
             or (c.showcase_id = s.id and c.from_showcase)
             or (nullif(btrim(coalesce(p ->> 'email', '')), '') is not null
                 and lower(btrim(coalesce(c.email, ''))) = lower(btrim(p ->> 'email')))
           )
      ) as hide_email,
      exists (
        select 1
          from public.groups g
          join public.team_cards c on c.user_id = g.founder_id
         where g.id = s.group_id
           and 'phone' = any (c.hidden)
           and (
             c.card_key = s.card_key
             or (c.showcase_id = s.id and c.from_showcase)
             or (nullif(btrim(coalesce(p ->> 'phone', '')), '') is not null
                 and btrim(coalesce(c.phone, '')) = btrim(p ->> 'phone'))
           )
      ) as hide_phone
    from s
  )
  select case
    when p is null then null
    else p
      || case when p ? 'email' and coalesce((select hide_email from h), false) then jsonb_build_object('email', null) else '{}'::jsonb end
      || case when p ? 'phone' and coalesce((select hide_phone from h), false) then jsonb_build_object('phone', null) else '{}'::jsonb end
  end;
$$;
revoke all on function public.showcase_founder_hides(uuid, jsonb) from public, anon, authenticated;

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
  select public.showcase_founder_hides(s.id, public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links))
    into v from public.showcases s where s.id = p_showcase;
  return v;
end;
$$;

create or replace function public.showcase_card_by_key(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.showcase_founder_hides(s.id, public.showcase_card_strip(jsonb_build_object(
      'id', s.id, 'name', s.name, 'slug', s.slug, 'logo_path', s.logo_path, 'cover_path', s.cover_path,
      'about', s.about, 'kiez', s.kiez, 'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email,
      'phone', s.phone, 'website', s.website, 'links', to_jsonb(s.links), 'booking_url', s.booking_url,
      'calendar_feed', false, 'search_listing', false, 'payment_links', s.payment_links, 'services', s.services,
      'services_collapsed', s.services_collapsed, 'bg_color', s.bg_color, 'opening_hours', s.opening_hours,
      'imprint', s.imprint, 'terms', s.terms, 'entries', '[]'::jsonb
    ), s.card_only, s.card_only_links))
    || jsonb_build_object('contact_mail', nullif(btrim(coalesce(s.email, '')), '') is not null, 'card_enabled', s.card_enabled)
  from public.showcases s
  join public.card_share_links l on l.token = p_key
  where s.slug = lower(p_slug) and s.visibility in ('public', 'invite') and public.showcase_online(s.id) and s.card_enabled
    and (l.showcase_id = s.id or exists (
      select 1 from public.team_cards c where c.id = l.team_card_id and c.showcase_id = s.id and c.enabled
    ));
$$;
