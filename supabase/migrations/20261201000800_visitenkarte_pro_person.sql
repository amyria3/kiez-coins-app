-- Eigene Digitale Visitenkarte für jede Person im Team (Daria, 2026-12-01: „Jede Person im Team bekommt eine eigene
-- Karte“). Plan: Claude Doc „Plan: Eigene Visitenkarte pro Person im Team“. Baut auf 20261201000700_nur_visitenkarte.
--
-- * team_cards: höchstens eine Karte je Person und Schaufenster. Die Person trägt Klarname, Rolle, Foto, Mail,
--   Telefon und eigene Links ein; Logo, Adresse, Öffnungszeiten und Services kommen vom Schaufenster. Das Profil
--   (Deckname) bleibt davon getrennt.
-- * Jedes Mitglied der Gruppe hinter dem Schaufenster darf eine Karte anlegen. Die Gründer:in sieht die Karten ihres
--   Teams und kann eine ausschalten, ändert aber keine Angaben.
-- * Adresse: kiezcoins.de/s/<kurzname>/<person>?k=<schlüssel>. Ohne gültigen Schlüssel gibt die Datenbank nichts
--   heraus. Der Schlüssel allein findet die Karte, auch wenn sich ein Kurzname ändert (NFC-Sticker bleiben gültig).
-- * Verlässt die Person die Gruppe, löscht ein Trigger ihre Angaben sofort. Es bleibt eine leere Zeile mit Schlüssel,
--   damit der alte Link auf die Karte des Schaufensters weiterleitet.
-- * Lesen und Schreiben nur über Funktionen; die Tabelle selbst lesen nur die Person und die Gründer:in.
-- * showcase_card_fields nimmt auch den Schlüssel einer Personenkarte an: Angaben „Nur auf Deiner Visitenkarte“
--   stehen damit auch auf den Personenkarten.
--
-- Das Skript läuft auch ein zweites Mal ohne Fehler.

create table if not exists public.team_cards (
  id uuid primary key default gen_random_uuid(),
  showcase_id uuid not null references public.showcases (id) on delete cascade,
  -- null: Die Person ist nicht mehr im Team, die Zeile hält nur noch den Schlüssel für die Weiterleitung
  user_id uuid references public.profiles (id) on delete set null,
  slug text not null check (
    slug ~ '^[a-z0-9][a-z0-9-]{1,19}$'
    and slug not in ('visitenkarte', 'kontakt', 'termine', 'karte', 'app', 'api')
  ),
  card_key text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)
    check (card_key ~ '^[0-9a-f]{16}$'),
  name text check (name is null or char_length(btrim(name)) between 1 and 60),
  role text check (role is null or char_length(btrim(role)) between 1 and 60),
  photo_path text,
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()/-]{5,30}$'),
  links text[] not null default '{}' check (cardinality(links) <= 5),
  -- Die Gründer:in kann eine Karte ausschalten; sie öffnet dann wie eine verlassene Karte das Schaufenster
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (showcase_id, user_id),
  unique (showcase_id, slug),
  -- Eine aktive Karte hat immer einen Namen
  check (user_id is null or name is not null)
);
create index if not exists team_cards_user_idx on public.team_cards (user_id);

alter table public.team_cards enable row level security;

-- Lesen: die eigene Karte und, für die Gründer:in, alle Karten des Schaufensters. Schreiben nur über Funktionen.
drop policy if exists team_cards_select on public.team_cards;
create policy team_cards_select on public.team_cards for select to authenticated
  using (user_id = (select auth.uid()) or public.is_showcase_founder(showcase_id));
revoke all on public.team_cards from anon, authenticated;
grant select (id, showcase_id, user_id, slug, card_key, name, role, photo_path, email, phone, links, enabled, created_at, updated_at)
  on public.team_cards to authenticated;

-- Links: nur https, höchstens 300 Zeichen, ohne Leere und Doppelte
create or replace function public.team_card_clean_links(p_links text[])
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(l order by i), '{}')
    from (
      select btrim(l) as l, min(i) as i
        from unnest(coalesce(p_links, '{}')) with ordinality x(l, i)
       where btrim(l) ~* '^https://' and char_length(btrim(l)) <= 300
       group by btrim(l)
    ) y;
$$;
revoke all on function public.team_card_clean_links(text[]) from public, anon, authenticated;

-- Eigene Karte anlegen oder ändern. Fehler als Text mit Code (wie group_error): not_member, slug_invalid,
-- slug_taken, name_invalid, email_invalid, phone_invalid, links_invalid.
create or replace function public.save_team_card(
  p_showcase uuid,
  p_slug text,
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
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_role text := nullif(btrim(coalesce(p_role, '')), '');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_links text[] := public.team_card_clean_links(p_links);
  v_row public.team_cards;
begin
  if (select auth.uid()) is null or not public.is_showcase_member(p_showcase) then
    raise exception 'Nur Mitglieder des Teams haben eine eigene Visitenkarte.' using errcode = 'P0001', hint = 'not_member';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,19}$' or v_slug like 'x-%' or v_slug in ('visitenkarte', 'kontakt', 'termine', 'karte', 'app', 'api') then
    raise exception 'Die Adresse braucht 2 bis 20 Zeichen: Kleinbuchstaben, Ziffern und Bindestrich.' using errcode = 'P0001', hint = 'slug_invalid';
  end if;
  if exists (
    select 1 from public.team_cards c
     where c.showcase_id = p_showcase and c.slug = v_slug and c.user_id is distinct from (select auth.uid())
  ) then
    raise exception 'Diese Adresse hat schon jemand im Team.' using errcode = 'P0001', hint = 'slug_taken';
  end if;
  if v_name is null or char_length(v_name) > 60 then
    raise exception 'Gib einen Namen mit höchstens 60 Zeichen ein.' using errcode = 'P0001', hint = 'name_invalid';
  end if;
  if v_role is not null and char_length(v_role) > 60 then
    v_role := left(v_role, 60);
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

  insert into public.team_cards as c (showcase_id, user_id, slug, name, role, photo_path, email, phone, links)
  values (p_showcase, (select auth.uid()), v_slug, v_name, v_role, nullif(btrim(coalesce(p_photo_path, '')), ''), v_email, v_phone, v_links)
  on conflict (showcase_id, user_id) do update set
    slug = excluded.slug,
    name = excluded.name,
    role = excluded.role,
    photo_path = excluded.photo_path,
    email = excluded.email,
    phone = excluded.phone,
    links = excluded.links,
    updated_at = now()
  returning * into v_row;
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.save_team_card(uuid, text, text, text, text, text, text, text[]) from public, anon;
grant execute on function public.save_team_card(uuid, text, text, text, text, text, text, text[]) to authenticated;

-- Eigene Karte löschen: Die Angaben verschwinden, der Schlüssel bleibt für die Weiterleitung
create or replace function public.delete_team_card(p_showcase uuid)
returns void language sql security definer set search_path = '' as $$
  update public.team_cards c
     set user_id = null, name = null, role = null, photo_path = null, email = null, phone = null, links = '{}',
         slug = 'x-' || substr(c.card_key, 1, 12), updated_at = now()
   where c.showcase_id = p_showcase and c.user_id = (select auth.uid());
$$;
revoke all on function public.delete_team_card(uuid) from public, anon;
grant execute on function public.delete_team_card(uuid) to authenticated;

-- Gründer:in schaltet eine Karte ihres Teams aus oder wieder ein
create or replace function public.set_team_card_enabled(p_card uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.team_cards c set enabled = coalesce(p_enabled, true), updated_at = now()
   where c.id = p_card and public.is_showcase_founder(c.showcase_id);
  if not found then
    raise exception 'Nur die Gründer:in kann Karten des Teams ein- und ausschalten.' using errcode = 'P0001', hint = 'not_founder';
  end if;
end;
$$;
revoke all on function public.set_team_card_enabled(uuid, boolean) from public, anon;
grant execute on function public.set_team_card_enabled(uuid, boolean) to authenticated;

-- Austritt aus der Gruppe: Angaben sofort löschen, Schlüssel behalten, Kurzname freigeben
create or replace function public.team_cards_on_leave()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.team_cards c
     set user_id = null, name = null, role = null, photo_path = null, email = null, phone = null, links = '{}',
         slug = 'x-' || substr(c.card_key, 1, 12), updated_at = now()
    from public.showcases s
   where s.id = c.showcase_id and s.group_id = old.group_id and c.user_id = old.user_id;
  return old;
end;
$$;
revoke all on function public.team_cards_on_leave() from public, anon, authenticated;
drop trigger if exists team_cards_on_leave on public.group_members;
create trigger team_cards_on_leave after delete on public.group_members
  for each row execute function public.team_cards_on_leave();

-- Personenkarte von außen, nur mit Schlüssel. Ergebnis:
-- * {"card": {…}} mit Angaben der Person, Kurzname von Schaufenster und Person (für Weiterleitungen nach Umbenennen)
-- * {"moved_to": "<kurzname>"} wenn der Schlüssel zu einer verlassenen oder ausgeschalteten Karte gehört: Weiter zur
--   Karte des Schaufensters, ohne Angaben der Person
-- * null, wenn Schlüssel oder Schaufenster nicht passen (Schaufenster nicht öffentlich oder nicht online)
create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when c.user_id is not null and c.enabled then jsonb_build_object('card', jsonb_build_object(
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

-- Angaben „Nur auf Deiner Visitenkarte“: auch mit dem Schlüssel einer aktiven Personenkarte desselben Schaufensters
-- (sonst wie 20261201000700). `card_key` bleibt der Schlüssel, mit dem gefragt wurde.
create or replace function public.showcase_card_fields(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email, 'phone', s.phone,
    'links', to_jsonb(s.links), 'website', s.website, 'card_key', p_key
  )
  from public.showcases s
  where s.slug = lower(p_slug) and p_key is not null and public.showcase_online(s.id)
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
