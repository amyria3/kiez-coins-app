-- Link zur Digitalen Visitenkarte: dauerhaft, 2 Stunden alles (Maria, 09.12.2026). Baut auf 20261209000300 auf.
--
-- 20261209000300 hat die offene Karte, die Sitemap-Liste und die Kartensuche entfernt; das bleibt. Ihr Link zeigte
-- danach nach 24 Stunden gar nichts mehr. Maria: „Ich gebe den Leuten die Karte, damit sie das sehen können.“ Ab hier:
-- 1. Der Link zur Digitalen Visitenkarte gilt dauerhaft, solange die Karte eingeschaltet ist. In den ersten 2 Stunden
--    nach dem Teilen zeigt er alles, danach die Karte ohne ausgeblendete Angaben (wie bis 04.12., Fenster vorher 24
--    Stunden; Maria: „für den Volllink die Lebensdauer reduzieren auf 2h“). Ist nichts ausgeblendet, zeigt er dauerhaft
--    alles (Maria, 07.12.2026). Dasselbe gilt für die Karte eines Schaufensters, auch bei „Etwas exklusiver“ (Maria:
--    sonst „ein sinnloser Widerspruch“). Alte 16-stellige Schlüssel (vor 04.12.) sagen weiter nur „abgelaufen“.
-- 2. Karte zu einer konspirativen Gruppe: nicht erreichbar (Daria, 02.12.2026). Die Prüfung fehlte seit 20261204000100,
--    obwohl die App „nicht erreichbar“ sagt; live betraf das keine Karte.
-- 3. Mitglieder der Gruppe sehen die Karte zu ihrer Gruppe angemeldet in der App (group_member_cards, für den Knopf im
--    Profil der Person).
-- 4. Mitglieder der Gruppe sehen alles, was auf der Karte steht, wie beim Schaufenster, auch Ausgeblendetes (Maria,
--    09.12.2026: „Gruppenmitglieder sehen, was auf der Karte steht, wie beim Schaufenster. Will ich eine Gruppe haben nur
--    für den Core Team oder so dann erstelle ich eine“). Der Schalter „Sichtbar für Mitglieder der Gruppe ‹Name›“
--    (group_shown, 20261207000800) entfällt; die Spalte bleibt, wird aber nicht mehr gelesen.
-- 5. Rollen addieren sich: Wer angemeldet ist, sieht über jeden Link, auch nach den 2 Stunden, was seine Rolle sieht
--    (Maria, 09.12.2026: „bin ich mit dem Account angemeldet und Mitglied der Gruppe, wieso sollten Daten vor mir
--    verborgen werden?“). Eine Stelle dafür: team_card_sees_all.
-- 6. Karte zu einer konspirativen Gruppe oder einem konspirativen Schaufenster: Die Daten bleiben, aber in der App
--    gibt es die Karte für niemanden mehr, auch nicht für die Person selbst und die Gründer:in (Maria, 09.12.2026: „Die
--    Daten dürfen in der Datenbank bleiben, die Karte hört aber für die Nutzer:innen auf, zu existieren.“, „In beiden
--    Fällen darf es die Digitale Visitenkarte ja nicht geben“). Zurück auf „Etwas exklusiver“: wieder da. Neu anlegen
--    geht dort nicht.

-- 1. Neuer Link zur Digitalen Visitenkarte: 2 Stunden alles (Maria, 09.12.2026: „für den Volllink die Lebensdauer
-- reduzieren auf 2h“). expires_at heißt seitdem: bis dahin auch ausgeblendete Angaben. Der Link selbst bleibt.
create or replace function public.create_card_share_link(p_card uuid default null, p_showcase uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := (select auth.uid());
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires timestamptz := now() + interval '2 hours';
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

revoke all on function public.create_card_share_link(uuid, uuid) from public, anon;
grant execute on function public.create_card_share_link(uuid, uuid) to authenticated;

-- Gibt es die Karte? Nur ohne Gruppe oder zu einer Gruppe mit „Etwas exklusiver“, nie mit konspirativem Schaufenster.
create or replace function public.team_card_exists(p_group uuid, p_showcase uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (p_group is null or exists (select 1 from public.groups g where g.id = p_group and g.visibility = 'invite'))
     and (p_showcase is null or exists (select 1 from public.showcases s where s.id = p_showcase and s.visibility in ('public', 'invite')));
$$;
revoke all on function public.team_card_exists(uuid, uuid) from public, anon;
grant execute on function public.team_card_exists(uuid, uuid) to authenticated;

-- 4./5. Wer die ganze Karte sieht, auch Ausgeblendetes und auch nach den 2 Stunden: die Person selbst, die
-- Gründer:in und alle Mitglieder der Gruppe, zu der die Karte gehört (Gruppe auf „Etwas exklusiver“, Schaufenster nicht
-- konspirativ). Nur für die Abfragen unten, nicht direkt aufrufbar.
create or replace function public.team_card_sees_all(p_card public.team_cards)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
    p_card.user_id = (select auth.uid())
    or (p_card.group_id is not null
        and public.team_card_exists(p_card.group_id, p_card.showcase_id)
        and exists (select 1 from public.group_members m where m.group_id = p_card.group_id and m.user_id = (select auth.uid())))
  );
$$;
revoke all on function public.team_card_sees_all(public.team_cards) from public, anon, authenticated;

-- Personenkarte über den Link: dauerhaft, solange die Karte eingeschaltet ist. Nach den 2 Stunden ohne ausgeblendete
-- Mail, ausgeblendetes Telefon und ausgeblendete Links, außer die angemeldete Person sieht sie aus ihrer Rolle heraus
-- (team_card_sees_all). Alter Schlüssel oder ausgeschaltete Karte: nur „abgelaufen“, ohne Kurznamen.
create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when l.token is not null and c.enabled
         and (c.showcase_id is null or (s.visibility in ('public', 'invite') and public.showcase_online(s.id)))
         -- Gruppe konspirativ: Karte nicht erreichbar (Daria, 02.12.2026; seit 20261204000100 fehlte die Prüfung)
         and (c.group_id is null or exists (select 1 from public.groups g where g.id = c.group_id and g.visibility = 'invite'))
      then jsonb_build_object('card', jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'showcase_slug', coalesce(s.slug, target.slug), 'card_key', l.token,
        'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
        'email', case when l.expires_at > now() or not ('email' = any (coalesce(c.hidden, '{}')))
                        or public.team_card_sees_all(c) then c.email end,
        'phone', case when l.expires_at > now() or not ('phone' = any (coalesce(c.hidden, '{}')))
                        or public.team_card_sees_all(c) then c.phone end,
        'links', case when l.expires_at > now() or public.team_card_sees_all(c) then to_jsonb(c.links)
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
revoke all on function public.public_team_card(text) from public;
grant execute on function public.public_team_card(text) to anon, authenticated, service_role;

-- Karte eines Schaufensters über den Link: Der Rahmen (ohne Angaben, die nur auf der Karte stehen, showcase_card_strip)
-- bleibt erreichbar, auch bei „Etwas exklusiver“. Ausgeblendetes gibt weiter nur showcase_card_fields in den 2 Stunden.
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
  join public.card_share_links l on l.token = p_key
  where s.slug = lower(p_slug) and s.visibility in ('public', 'invite') and public.showcase_online(s.id) and s.card_enabled
    and (l.showcase_id = s.id or exists (
      select 1 from public.team_cards c where c.id = l.team_card_id and c.showcase_id = s.id and c.enabled
    ));
$$;
revoke all on function public.showcase_card_by_key(text, text) from public;
grant execute on function public.showcase_card_by_key(text, text) to anon, authenticated;

-- 3. Karten für Mitglieder der Gruppe, nur angemeldet in der App (Maria, 09.12.2026: Knopf im Profil der Person). Eine
-- Karte zu einer Gruppe sehen die Mitglieder dieser Gruppe ganz, auch Ausgeblendetes. Keine Web-Adresse, kein anon.
create or replace function public.group_member_cards(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'slug', c.slug, 'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
      'email', c.email, 'phone', c.phone, 'links', to_jsonb(c.links),
      'group_id', g.id, 'group_name', g.name, 'showcase_name', s.name
    ) order by g.name), '[]'::jsonb)
    from public.team_cards c
    join public.groups g on g.id = c.group_id
    left join public.showcases s on s.id = c.showcase_id
   where c.user_id = p_user and c.enabled and (select auth.uid()) is not null and c.user_id <> (select auth.uid())
     and public.team_card_exists(c.group_id, c.showcase_id)
     and exists (select 1 from public.group_members m where m.group_id = c.group_id and m.user_id = (select auth.uid()));
$$;
revoke all on function public.group_member_cards(uuid) from public, anon;
grant execute on function public.group_member_cards(uuid) to authenticated;

-- 6. Karte zu einer konspirativen Gruppe oder einem konspirativen Schaufenster gibt es in der App für niemanden. Die
-- Zeile bleibt in der Datenbank.

drop policy if exists team_cards_select on public.team_cards;
create policy team_cards_select on public.team_cards for select to authenticated
  using ((user_id = (select auth.uid()) or public.is_showcase_founder(showcase_id)) and public.team_card_exists(group_id, showcase_id));

-- Neu anlegen: nur zu Gruppen mit „Etwas exklusiver“ (K5) und nie mit konspirativem Schaufenster
create or replace function public.team_cards_k5()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and new.group_id is not null
     and (tg_op = 'INSERT' or new.group_id is distinct from old.group_id) then
    if not exists (select 1 from public.groups g where g.id = new.group_id and g.visibility = 'invite') then
      raise exception 'Eine Visitenkarte bezieht sich nur auf eine Gruppe mit „Etwas exklusiver“. Die Gründer:in stellt das in der Gruppe ein.'
        using errcode = 'P0001', hint = 'group_hidden';
    end if;
    if exists (select 1 from public.showcases s where s.group_id = new.group_id and s.visibility = 'hidden') then
      raise exception 'Zu einer Gruppe mit konspirativem Schaufenster gibt es keine Visitenkarte.'
        using errcode = 'P0001', hint = 'showcase_hidden';
    end if;
  end if;
  return new;
end;
$$;
