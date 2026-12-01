-- Zwei Schalter (Daria, 2026-12-01): „Nicht jede Gruppe braucht ein Schaufenster“ und „Nicht jede Gruppe braucht eine
-- digitale Visitenkarte, auch das sollte ich in den Einstellungen an und ausmachen dürfen“. Beide von Anfang an an
-- (AGENTS.md: nichts ist von Anfang an aus). Aus löscht nichts, wieder an ist alles wie vorher.
--
-- 1. groups.showcase_on, Gruppeneinstellungen › „Schaufenster“ (nur Gründer:in, set_group_showcase). Aus: Die Gruppe
--    legt kein Schaufenster an, ein bestehendes ist offline wie bei der Sperre durch die Moderation (20261110001600):
--    Nur Mitglieder sehen es noch, /s/<kurzname> antwortet mit 404, Posts verschwinden aus dem Feed. Dafür sagt
--    gruppen_feature('schaufenster', Gruppe) dann false; alle Stellen, die offline prüfen, folgen von selbst.
--    Aufbewahrung (Daria, 2026-12-01): Bleibt der Schalter 120 Tage aus, löscht ein nächtlicher Lauf das Schaufenster
--    samt Posts und Terminen (wie „Schaufenster löschen“). groups.showcase_off_at merkt sich den Tag des Ausschaltens,
--    Einschalten setzt ihn zurück. Eine Vorwarnung per Mail gibt es noch nicht (To-do).
--
-- 2. showcases.card_enabled, Schaufenster › Funktionen › „Digitale Visitenkarte“ (Gründer:in, wie Kalender-Abo).
--    showcase_schalter liefert 'karte', die App blendet damit die Pille im Kopf, die Abschnitte in der Verwaltung, den
--    Schnellzugriff und den NFC-Sticker aus. public_showcase liefert 'card_enabled', die Seite im Web lässt den
--    Kartenabschnitt weg und leitet /visitenkarte auf die Seite um. Schlüssel (?k=) öffnen dann keine Angaben „nur für
--    Team und Follower:innen“ mehr (showcase_card_fields), Personenkarten leiten auf das Schaufenster um
--    (public_team_card, 'moved_to'). Die Schlüssel bleiben dieselben.
--
-- Voraussetzung: 20261201000700_nur_visitenkarte.sql und 20261201000800_visitenkarte_pro_person.sql. Läuft auch
-- mehrfach ohne Fehler.

-- 1. Schaufenster der Gruppe -------------------------------------------------------------------------------------

alter table public.groups add column if not exists showcase_on boolean not null default true;
alter table public.groups add column if not exists showcase_off_at timestamptz;

create or replace function public.set_group_showcase(p_group_id uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.group_members m
     where m.group_id = p_group_id and m.user_id = auth.uid() and m.role = 'founder'
  ) then
    perform public.group_error('Nur die Initiator:in kann das Schaufenster ein- und ausschalten.', 'not_founder');
  end if;
  update public.groups
     set showcase_on = p_on,
         showcase_off_at = case when p_on then null else coalesce(showcase_off_at, now()) end
   where id = p_group_id;
end;
$$;
revoke execute on function public.set_group_showcase(uuid, boolean) from public, anon;
grant execute on function public.set_group_showcase(uuid, boolean) to authenticated;

-- Wie 20261110001600, dazu: Schaufenster von der Gruppe ausgeschaltet = aus, vor jeder Freischaltung
create or replace function public.gruppen_feature(p_key text, p_group_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_key = 'schaufenster'
         and exists (select 1 from public.groups gr where gr.id = p_group_id and not gr.showcase_on) then false
    else coalesce(
      (select g.enabled from public.feature_grants g
        where g.feature_key = p_key and g.group_id = p_group_id and g.until > now()),
      (select g.enabled from public.feature_grants g join public.groups gr on gr.founder_id = g.user_id
        where gr.id = p_group_id and g.feature_key = p_key and g.until > now()),
      (select f.default_on from public.features f where f.key = p_key),
      true)
  end;
$$;
revoke all on function public.gruppen_feature(text, uuid) from public, anon;
grant execute on function public.gruppen_feature(text, uuid) to authenticated;

-- Nach 120 Tagen aus: Schaufenster löschen, Posts und Termine gehen mit (on delete cascade). Die Gruppe bleibt.
create or replace function public.delete_switched_off_showcases()
returns void language sql security definer set search_path = '' as $$
  delete from public.showcases s
   using public.groups g
   where g.id = s.group_id and not g.showcase_on and g.showcase_off_at < now() - interval '120 days';
$$;
revoke all on function public.delete_switched_off_showcases() from public, anon, authenticated;

-- Täglich nachts; cron.schedule ersetzt einen Auftrag mit demselben Namen
select cron.schedule('delete-switched-off-showcases', '45 3 * * *', 'select public.delete_switched_off_showcases()');

-- 2. Digitale Visitenkarte ---------------------------------------------------------------------------------------

alter table public.showcases add column if not exists card_enabled boolean not null default true;
grant select (card_enabled), update (card_enabled) on public.showcases to authenticated;

create or replace function public.showcase_schalter(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'online', public.gruppen_feature('schaufenster', s.group_id),
    'posten', public.gruppen_feature('schaufenster', s.group_id) and public.gruppen_feature('schaufenster_posten', s.group_id),
    'mehr', public.gruppen_feature('schaufenster_mehr', s.group_id),
    'karte', s.card_enabled)
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_schalter(uuid) from public, anon;
grant execute on function public.showcase_schalter(uuid) to authenticated;

create or replace function public.public_showcase(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.showcase_card_strip(f.full, s.card_only, s.card_only_links)
         || jsonb_build_object(
              'contact_mail', nullif(btrim(coalesce(f.full ->> 'email', '')), '') is not null,
              'card_enabled', s.card_enabled)
    from (select public.public_showcase_full(p_slug) as full) f
    join public.showcases s on s.id = (f.full ->> 'id')::uuid;
$$;
revoke all on function public.public_showcase(text) from public;
grant execute on function public.public_showcase(text) to anon, authenticated;

create or replace function public.showcase_card_fields(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email, 'phone', s.phone,
    'links', to_jsonb(s.links), 'website', s.website, 'card_key', p_key
  )
  from public.showcases s
  where s.slug = lower(p_slug) and p_key is not null and public.showcase_online(s.id) and s.card_enabled
    and (
      s.card_key = p_key
      or exists (
        select 1 from public.team_cards c
         where c.showcase_id = s.id and c.card_key = p_key and c.user_id is not null and c.enabled
      )
    );
$$;
revoke all on function public.showcase_card_fields(text, text) from public;
grant execute on function public.showcase_card_fields(text, text) to anon, authenticated, service_role;

create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when c.user_id is not null and c.enabled and s.card_enabled then jsonb_build_object('card', jsonb_build_object(
      'id', c.id, 'slug', c.slug, 'showcase_slug', s.slug, 'card_key', c.card_key, 'name', c.name, 'role', c.role,
      'photo_path', c.photo_path, 'email', c.email, 'phone', c.phone, 'links', to_jsonb(c.links)))
    else jsonb_build_object('moved_to', s.slug)
  end
  from public.team_cards c
  join public.showcases s on s.id = c.showcase_id
  where p_key ~ '^[0-9a-f]{16}$' and c.card_key = p_key
    and s.visibility = 'public' and public.showcase_online(s.id);
$$;
revoke all on function public.public_team_card(text) from public;
grant execute on function public.public_team_card(text) to anon, authenticated, service_role;
