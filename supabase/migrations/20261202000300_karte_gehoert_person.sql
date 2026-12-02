-- Visitenkarte gehört der Person (Daria, 02.12.2026, Regel-Dokument „Modell: Gruppe, Schaufenster, Visitenkarte“,
-- https://claude.ai/artifact/QXKxLFGd895pM2iSosqAtu, V1 bis V10, X1).
--
-- * Eine Personenkarte hat keinen Bezug oder den Bezug zu einer Gruppe, in der die Person Mitglied ist (V2). Neu ist
--   team_cards.group_id. showcase_id bleibt und zeigt immer auf das Schaufenster dieser Gruppe, falls es eins gibt:
--   Daraus holt „Angaben aus ‹Schaufenster› übernehmen“ (V5, V6). Ohne Bezug sind beide leer.
-- * Höchstens eine Karte ohne Bezug und eine je Gruppe (V3).
-- * Gruppe verlassen oder Schaufenster löschen: Die Karte zu dieser Gruppe geht verloren (V9, V10). Wie bisher bleibt
--   eine leere Zeile mit Schlüssel, damit der alte Link nicht ins Leere läuft.
-- * Teilen-Link jeder Personenkarte: kiezcoins.de/k/<schlüssel> (X1). Alte Links /s/<kurzname>/<person>?k= gehen weiter.
--   Der Kurzname der Person spielt für neue Karten keine Rolle mehr, die Datenbank vergibt ihn selbst.
-- * Die Karte des Schaufensters bleibt (S12), wird aber künftig von Hand eingeschaltet (K1): showcases.card_enabled
--   startet bei neuen Schaufenstern aus. Vorhandene Karten bleiben an, damit verschickte Links weiter gehen.
-- * Umzug (Ü1): Die Karte des Schaufensters „Maria Arkadieff“ (Gruppe nur Daria) wird Darias Personenkarte ohne Bezug,
--   mit demselben Schlüssel. Die Karte des Schaufensters wird dafür ausgeschaltet; der alte Link führt über den
--   Schlüssel zur Personenkarte (api/s.mjs, app s/[slug]/visitenkarte).
-- * save_team_card, delete_team_card und set_team_card_from_showcase bleiben für ältere Fassungen der App.
--
-- Voraussetzung: 20261201000800, 20261201001000, 20261202000200. Läuft auch ein zweites Mal ohne Fehler.

-- 1. Bezug zur Gruppe ---------------------------------------------------------------------------------------------

alter table public.team_cards alter column showcase_id drop not null;
alter table public.team_cards add column if not exists group_id uuid references public.groups (id) on delete set null;
grant select (group_id) on public.team_cards to authenticated;

-- Schaufenster löschen nimmt die Zeilen nicht mehr mit, sie werden geleert (siehe 4.)
alter table public.team_cards drop constraint if exists team_cards_showcase_id_fkey;
alter table public.team_cards add constraint team_cards_showcase_id_fkey
  foreign key (showcase_id) references public.showcases (id) on delete set null;

-- Vorhandene Karten bekommen die Gruppe ihres Schaufensters
update public.team_cards c set group_id = s.group_id
  from public.showcases s where s.id = c.showcase_id and c.group_id is null;

create unique index if not exists team_cards_one_per_group
  on public.team_cards (user_id, group_id) where user_id is not null and group_id is not null;
create unique index if not exists team_cards_one_without
  on public.team_cards (user_id) where user_id is not null and group_id is null;
create index if not exists team_cards_group_idx on public.team_cards (group_id);

-- Bezug und Schaufenster passen immer zusammen: Gruppe aus dem Schaufenster (ältere App), Schaufenster aus der Gruppe
create or replace function public.team_cards_bezug()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.group_id is null and new.showcase_id is not null and new.user_id is not null then
    select s.group_id into new.group_id from public.showcases s where s.id = new.showcase_id;
  end if;
  if new.group_id is not null and new.user_id is not null then
    new.showcase_id := (select s.id from public.showcases s where s.group_id = new.group_id);
  end if;
  return new;
end;
$$;
revoke all on function public.team_cards_bezug() from public, anon, authenticated;
-- Name sortiert vor team_cards_from_showcase: Erst steht das Schaufenster fest, dann gleicht der Abgleich ab
drop trigger if exists team_cards_bezug on public.team_cards;
create trigger team_cards_bezug before insert or update on public.team_cards
  for each row execute function public.team_cards_bezug();

-- Neues Schaufenster einer Gruppe: Karten zu dieser Gruppe hängen sich an
create or replace function public.team_cards_new_showcase()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.team_cards c set showcase_id = new.id, updated_at = now()
   where c.group_id = new.group_id and c.user_id is not null and c.showcase_id is null;
  return new;
end;
$$;
revoke all on function public.team_cards_new_showcase() from public, anon, authenticated;
drop trigger if exists team_cards_new_showcase on public.showcases;
create trigger team_cards_new_showcase after insert on public.showcases
  for each row execute function public.team_cards_new_showcase();

-- 2. Abgleich nur mit Schaufenster ----------------------------------------------------------------------------------

-- Wie 20261202000200, dazu: Ohne Schaufenster gibt es nichts abzugleichen
create or replace function public.team_cards_from_showcase()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  s public.showcases;
begin
  if new.user_id is null or new.showcase_id is null then
    new.from_showcase := false;
    return new;
  end if;
  select * into s from public.showcases where id = new.showcase_id;
  if new.from_showcase then
    new.name := left(btrim(s.name), 60);
    new.email := null;
    new.phone := null;
    new.photo_path := null;
    new.links := '{}';
  elsif tg_op = 'UPDATE' and old.from_showcase then
    new.email := coalesce(new.email, nullif(lower(btrim(coalesce(s.email, ''))), ''));
    new.phone := coalesce(new.phone, nullif(btrim(coalesce(s.phone, '')), ''));
    if new.email is not null and (char_length(new.email) > 254 or new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
      new.email := null;
    end if;
    if new.phone is not null and new.phone !~ '^\+?[0-9 ()/-]{5,30}$' then
      new.phone := null;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.team_cards_from_showcase() from public, anon, authenticated;

-- 3. Eigene Karte anlegen, ändern, löschen --------------------------------------------------------------------------

-- p_card null: neue Karte mit Bezug p_group (null = ohne Bezug). Sonst die eigene Karte p_card ändern; der Bezug
-- bleibt. Fehler als Text mit Code: not_member, card_exists, no_card, name_invalid, email_invalid, phone_invalid,
-- links_invalid.
create or replace function public.save_person_card(
  p_card uuid,
  p_group uuid,
  p_name text,
  p_role text default null,
  p_photo_path text default null,
  p_email text default null,
  p_phone text default null,
  p_links text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_role text := left(nullif(btrim(coalesce(p_role, '')), ''), 60);
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_links text[] := public.team_card_clean_links(p_links);
  v_key text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  v_row public.team_cards;
begin
  if v_uid is null then
    raise exception 'Melde Dich an, um eine Visitenkarte anzulegen.' using errcode = 'P0001', hint = 'not_member';
  end if;
  if v_name is null or char_length(v_name) > 60 then
    raise exception 'Gib einen Namen mit höchstens 60 Zeichen ein.' using errcode = 'P0001', hint = 'name_invalid';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Die Mailadresse stimmt so nicht.' using errcode = 'P0001', hint = 'email_invalid';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()/-]{5,30}$' then
    raise exception 'Die Telefonnummer stimmt so nicht.' using errcode = 'P0001', hint = 'phone_invalid';
  end if;
  if cardinality(v_links) > 5 then
    raise exception 'Höchstens 5 eigene Links.' using errcode = 'P0001', hint = 'links_invalid';
  end if;

  if p_card is not null then
    update public.team_cards c set
      name = v_name, role = v_role, photo_path = nullif(btrim(coalesce(p_photo_path, '')), ''),
      email = v_email, phone = v_phone, links = v_links, updated_at = now()
     where c.id = p_card and c.user_id = v_uid
    returning * into v_row;
    if not found then
      raise exception 'Diese Karte gibt es nicht mehr. Lade die Seite neu, dann siehst Du Deine Karten.' using errcode = 'P0001', hint = 'no_card';
    end if;
    return to_jsonb(v_row);
  end if;

  if p_group is not null and not exists (
    select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_uid
  ) then
    raise exception 'Eine Karte zu einer Gruppe hast Du nur, solange Du in der Gruppe bist.' using errcode = 'P0001', hint = 'not_member';
  end if;
  if exists (
    select 1 from public.team_cards c
     where c.user_id = v_uid and c.group_id is not distinct from p_group
  ) then
    raise exception '%', case when p_group is null
      then 'Du hast schon eine Karte ohne Bezug. Ändere sie oder leg eine Karte zu einer Deiner Gruppen an.'
      else 'Zu dieser Gruppe hast Du schon eine Karte.' end
      using errcode = 'P0001', hint = 'card_exists';
  end if;

  insert into public.team_cards (user_id, group_id, slug, card_key, name, role, photo_path, email, phone, links)
  values (v_uid, p_group, 'k-' || substr(v_key, 1, 12), v_key, v_name, v_role,
          nullif(btrim(coalesce(p_photo_path, '')), ''), v_email, v_phone, v_links)
  returning * into v_row;
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.save_person_card(uuid, uuid, text, text, text, text, text, text[]) from public, anon;
grant execute on function public.save_person_card(uuid, uuid, text, text, text, text, text, text[]) to authenticated;

-- „Angaben aus ‹Schaufenster› übernehmen“ der eigenen Karte. Gibt die Karte zurück.
create or replace function public.set_person_card_from_showcase(p_card uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.team_cards;
begin
  if coalesce(p_on, false) and not exists (
    select 1 from public.team_cards c where c.id = p_card and c.user_id = (select auth.uid()) and c.showcase_id is not null
  ) then
    raise exception 'Übernehmen geht nur bei einer Karte zu einer Gruppe mit Schaufenster.' using errcode = 'P0001', hint = 'no_source';
  end if;
  update public.team_cards c set from_showcase = coalesce(p_on, false), updated_at = now()
   where c.id = p_card and c.user_id = (select auth.uid())
  returning * into v_row;
  if not found then
    raise exception 'Diese Karte gibt es nicht mehr. Lade die Seite neu, dann siehst Du Deine Karten.' using errcode = 'P0001', hint = 'no_card';
  end if;
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.set_person_card_from_showcase(uuid, boolean) from public, anon;
grant execute on function public.set_person_card_from_showcase(uuid, boolean) to authenticated;

-- Eigene Karte löschen: Angaben weg, Schlüssel und Bezug bleiben für den alten Link
create or replace function public.delete_person_card(p_card uuid)
returns void language sql security definer set search_path = '' as $$
  update public.team_cards c
     set user_id = null, name = null, role = null, photo_path = null, email = null, phone = null, links = '{}',
         from_showcase = false, slug = 'x-' || substr(c.card_key, 1, 12), updated_at = now()
   where c.id = p_card and c.user_id = (select auth.uid());
$$;
revoke all on function public.delete_person_card(uuid) from public, anon;
grant execute on function public.delete_person_card(uuid) to authenticated;

-- 4. Karte geht verloren -------------------------------------------------------------------------------------------

-- Gruppe verlassen (V9): die Karte zu dieser Gruppe leeren
create or replace function public.team_cards_on_leave()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.team_cards c
     set user_id = null, name = null, role = null, photo_path = null, email = null, phone = null, links = '{}',
         from_showcase = false, slug = 'x-' || substr(c.card_key, 1, 12), updated_at = now()
   where c.group_id = old.group_id and c.user_id = old.user_id;
  return old;
end;
$$;
revoke all on function public.team_cards_on_leave() from public, anon, authenticated;

-- Schaufenster löschen (V10): die Karten zu seiner Gruppe leeren, bevor der Fremdschlüssel sie losbindet
create or replace function public.team_cards_on_showcase_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.team_cards c
     set user_id = null, name = null, role = null, photo_path = null, email = null, phone = null, links = '{}',
         from_showcase = false, slug = 'x-' || substr(c.card_key, 1, 12), updated_at = now()
   where c.showcase_id = old.id and c.user_id is not null;
  return old;
end;
$$;
revoke all on function public.team_cards_on_showcase_delete() from public, anon, authenticated;
drop trigger if exists team_cards_on_showcase_delete on public.showcases;
create trigger team_cards_on_showcase_delete before delete on public.showcases
  for each row execute function public.team_cards_on_showcase_delete();

-- 5. Karte von außen über den Schlüssel ---------------------------------------------------------------------------

-- * {"card": {…}}: aktive Karte. showcase_slug ist leer bei einer Karte ohne Schaufenster.
-- * {"moved_to": "<kurzname>"}: Karte verloren oder ausgeschaltet, das Schaufenster ihrer Gruppe ist öffentlich
-- * {"gone": true}: Karte verloren, kein öffentliches Schaufenster („Diese Karte gibt es nicht mehr“, V9a)
-- * null: falscher Schlüssel
create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when c.user_id is not null and c.enabled
         and (c.showcase_id is null or (s.visibility = 'public' and public.showcase_online(s.id)))
      then jsonb_build_object('card', jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'showcase_slug', s.slug, 'card_key', c.card_key, 'name', c.name, 'role', c.role,
        'photo_path', c.photo_path, 'email', c.email, 'phone', c.phone, 'links', to_jsonb(c.links)))
    when s.id is not null and s.visibility = 'public' and public.showcase_online(s.id)
      then jsonb_build_object('moved_to', s.slug)
    else jsonb_build_object('gone', true)
  end
  from public.team_cards c
  left join public.showcases s on s.id = c.showcase_id
  where p_key ~ '^[0-9a-f]{16}$' and c.card_key = p_key;
$$;
revoke all on function public.public_team_card(text) from public;
grant execute on function public.public_team_card(text) to anon, authenticated, service_role;

-- 6. Karte des Schaufensters von Hand einschalten (K1) --------------------------------------------------------------

alter table public.showcases alter column card_enabled set default false;

-- 7. Umzug: Darias Karte (Ü1) ---------------------------------------------------------------------------------------

-- Nur, solange die Gruppe des Schaufensters aus genau einer Person besteht und die Karte noch nicht umgezogen ist
insert into public.team_cards (user_id, group_id, showcase_id, slug, card_key, name, email, phone, links, photo_path)
select g.founder_id, null, null, 'k-' || substr(s.card_key, 1, 12), s.card_key, left(btrim(s.name), 60),
       case when lower(btrim(coalesce(s.email, ''))) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then lower(btrim(s.email)) end,
       case when btrim(coalesce(s.phone, '')) ~ '^\+?[0-9 ()/-]{5,30}$' then btrim(s.phone) end,
       (public.team_card_clean_links(array_prepend(s.website, s.links)))[1:5],
       s.logo_path
  from public.showcases s
  join public.groups g on g.id = s.group_id
 where s.id = 'd9282088-cbc6-4383-b6bd-696aa3c5a728'
   and s.card_key ~ '^[0-9a-f]{16}$'
   and (select count(*) from public.group_members m where m.group_id = s.group_id) = 1
   and not exists (select 1 from public.team_cards c where c.card_key = s.card_key)
   and not exists (select 1 from public.team_cards c where c.user_id = g.founder_id and c.group_id is null);

update public.showcases s set card_enabled = false
 where s.id = 'd9282088-cbc6-4383-b6bd-696aa3c5a728'
   and exists (select 1 from public.team_cards c where c.card_key = s.card_key and c.user_id is not null);
