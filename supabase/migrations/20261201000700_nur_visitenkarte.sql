-- Angaben nur auf der Digitalen Visitenkarte (Daria, 2026-12-01: „Certain data should be only visible in Business
-- Card“, „only visible via direct contact share / digital Business Card“).
--
-- Adresse, E-Mail, Telefon und jeder Link lassen sich einzeln auf „Nur auf Deiner Visitenkarte“ stellen. Solche
-- Angaben stehen nicht auf der Schaufenster-Seite (App und Web), nicht in den Angaben für Suchmaschinen und nicht auf
-- der Karte, die man über den Kurznamen allein findet. Sie stehen nur auf der Visitenkarte, wenn sie mit dem
-- geheimen Kartenschlüssel geöffnet wird: QR-Code, „Visitenkarte teilen“, Link kopieren, Mail und .vcf nehmen ihn mit.
--
-- * showcases.card_only: welche der Angaben 'address', 'email', 'phone' nur auf der Karte stehen.
-- * showcases.card_only_links: Links (genauer Wortlaut), die nur auf der Karte stehen.
-- * showcases.card_key: geheimer Schlüssel der Karte, 16 Zeichen, je Schaufenster.
--   Alle drei Spalten sind nicht direkt lesbar. Das Team (Mitglieder der Gruppe) bekommt sie über showcase_private.
-- * public_showcase, showcase_private und showcase_details lassen diese Angaben weg. Die bisherigen Funktionen heißen
--   jetzt public_showcase_full, showcase_private_full und showcase_details_full und sind nur noch intern aufrufbar;
--   die neuen gleichnamigen Funktionen rufen sie auf und nehmen die Angaben heraus. Spätere Änderungen an den
--   Feldern gehören deshalb in die *_full-Fassungen.
-- * public_showcase meldet mit contact_mail, ob es eine Kontakt-Mail gibt, auch wenn sie nur auf der Karte steht:
--   „Kontakt schicken“ geht über die Edge Function an sie, ohne sie zu zeigen.
-- * showcase_card_fields(Kurzname, Schlüssel) gibt mit dem richtigen Schlüssel Adresse, Mail, Telefon und alle Links.
-- * Die Schaufenster-Suche zeigt keinen Punkt auf der Karte, wenn die Adresse nur auf der Visitenkarte steht.
--
-- Solange niemand etwas umstellt (card_only leer), liefern alle Funktionen dasselbe wie vorher.
-- Das Skript läuft auch ein zweites Mal ohne Fehler.

alter table public.showcases add column if not exists card_only text[] not null default '{}';
alter table public.showcases drop constraint if exists showcases_card_only_check;
alter table public.showcases add constraint showcases_card_only_check check (card_only <@ array['address', 'email', 'phone']::text[]);
alter table public.showcases add column if not exists card_only_links text[] not null default '{}';
alter table public.showcases drop constraint if exists showcases_card_only_links_check;
alter table public.showcases add constraint showcases_card_only_links_check check (cardinality(card_only_links) <= 10);
-- Zufällig je Zeile, auch für bestehende Schaufenster (flüchtiger Standardwert wird je Zeile berechnet)
alter table public.showcases add column if not exists card_key text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
grant update (card_only, card_only_links) on public.showcases to authenticated;

-- Angaben herausnehmen, die nur auf der Karte stehen. Fehlende Schlüssel in `p` bleiben fehlend.
create or replace function public.showcase_card_strip(p jsonb, p_card_only text[], p_card_links text[])
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  kept jsonb;
begin
  if p is null or (cardinality(p_card_only) = 0 and cardinality(p_card_links) = 0) then
    return p;
  end if;
  if 'address' = any(p_card_only) then p := p - array['address', 'lat', 'lng']; end if;
  if 'email' = any(p_card_only) then p := p - 'email'; end if;
  if 'phone' = any(p_card_only) then p := p - 'phone'; end if;
  if cardinality(p_card_links) > 0 then
    if jsonb_typeof(p -> 'links') = 'array' then
      select coalesce(jsonb_agg(l order by i), '[]'::jsonb) into kept
        from jsonb_array_elements_text(p -> 'links') with ordinality x(l, i)
       where l <> all(p_card_links);
      p := p || jsonb_build_object('links', kept);
      -- Die alte Spalte website ist der erste Link
      if p ? 'website' then
        p := p || jsonb_build_object('website', kept ->> 0);
      end if;
    elsif p ? 'website' and (p ->> 'website') = any(p_card_links) then
      p := p || jsonb_build_object('website', null);
    end if;
  end if;
  return p;
end;
$$;
revoke all on function public.showcase_card_strip(jsonb, text[], text[]) from public, anon, authenticated;

-- Bisherige Funktionen umbenennen (nur beim ersten Lauf)
do $$
begin
  if to_regprocedure('public.public_showcase_full(text)') is null then
    alter function public.public_showcase(text) rename to public_showcase_full;
  end if;
  if to_regprocedure('public.showcase_private_full(uuid)') is null then
    alter function public.showcase_private(uuid) rename to showcase_private_full;
  end if;
  if to_regprocedure('public.showcase_details_full(uuid)') is null then
    alter function public.showcase_details(uuid) rename to showcase_details_full;
  end if;
end;
$$;
revoke all on function public.public_showcase_full(text) from public, anon, authenticated;
revoke all on function public.showcase_private_full(uuid) from public, anon, authenticated;
revoke all on function public.showcase_details_full(uuid) from public, anon, authenticated;
-- Die Edge Function visitenkarte-mail braucht die Kontakt-Mail für „Kontakt schicken“
grant execute on function public.public_showcase_full(text) to service_role;

-- Mitglied der Gruppe des Schaufensters (das Team sieht und pflegt alle Angaben)
create or replace function public.is_showcase_member(p_showcase uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.showcases s join public.group_members m on m.group_id = s.group_id
     where s.id = p_showcase and m.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_showcase_member(uuid) from public, anon;
grant execute on function public.is_showcase_member(uuid) to authenticated;

create or replace function public.public_showcase(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.showcase_card_strip(f.full, s.card_only, s.card_only_links)
         || jsonb_build_object('contact_mail', nullif(btrim(coalesce(f.full ->> 'email', '')), '') is not null)
    from (select public.public_showcase_full(p_slug) as full) f
    join public.showcases s on s.id = (f.full ->> 'id')::uuid;
$$;
revoke all on function public.public_showcase(text) from public;
grant execute on function public.public_showcase(text) to anon, authenticated;

create or replace function public.showcase_private(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when public.is_showcase_member(s.id) then public.showcase_private_full(s.id) || jsonb_build_object(
      'card_only', to_jsonb(s.card_only), 'card_only_links', to_jsonb(s.card_only_links), 'card_key', s.card_key)
    else public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links)
  end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_private(uuid) from public, anon;
grant execute on function public.showcase_private(uuid) to authenticated;

create or replace function public.showcase_details(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when public.is_showcase_member(s.id) then public.showcase_details_full(s.id)
    else public.showcase_card_strip(public.showcase_details_full(s.id), s.card_only, s.card_only_links)
  end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_details(uuid) from public, anon;
grant execute on function public.showcase_details(uuid) to authenticated;

-- Mit dem Schlüssel der Karte: alle Kontaktangaben, auch die nur für die Karte
create or replace function public.showcase_card_fields(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email, 'phone', s.phone,
    'links', to_jsonb(s.links), 'website', s.website, 'card_key', s.card_key
  )
  from public.showcases s
  where s.slug = lower(p_slug) and p_key is not null and s.card_key = p_key and public.showcase_online(s.id);
$$;
revoke all on function public.showcase_card_fields(text, text) from public;
grant execute on function public.showcase_card_fields(text, text) to anon, authenticated, service_role;

-- Suche: kein Punkt auf der Karte, wenn die Adresse nur auf der Visitenkarte steht (sonst wie 20261201000300)
create or replace function public.schaufenster_suche(p_query text, p_limit int default 50)
returns table (id uuid, name text, slug text, logo_path text, kiez text, about text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  with q as (
    select '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select s.id, s.name, s.slug, s.logo_path, s.kiez, s.about,
         case when public.can_see_showcase(s.id) and not ('address' = any(s.card_only)) then s.lat::double precision end,
         case when public.can_see_showcase(s.id) and not ('address' = any(s.card_only)) then s.lng::double precision end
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
