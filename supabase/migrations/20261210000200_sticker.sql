-- Eigene Sticker (Maria Arkadieff, 2026-12-10: „eigene Kollektionen hochladen und auf Posts pappen“). Erster Schritt:
-- nur auf eigene Posts, Posts anderer kommen später als eigene Reaktion (Entscheidung 2026-12-10).
--
-- * sticker_collections: benannte Kollektionen einer Person, nur für sie selbst.
-- * stickers: Bilder einer Kollektion. Die Datei liegt im privaten Speicher `stickers` unter `<user-id>/<datei>.png`.
-- * challenges.stickers: Sticker auf dem Foto eines Posts, eine Liste {"path", "x", "y", "s", "r"}: Mitte als Anteil
--   der Fläche (0 bis 1), Seitenlänge als Anteil der kürzeren Seite des Fotos, Drehung in Grad. Wie photo_text eine Ebene über dem Foto,
--   das Foto selbst bleibt unverändert.
-- * Wer eine Sticker-Datei lesen darf: die Person selbst und alle, die einen Post sehen dürfen, auf dem sie klebt
--   (can_read_sticker, security invoker wie can_read_private_photo). Deshalb privat: Ein öffentlicher Speicher gäbe die
--   Datei allen, die ihre Adresse kennen, auch wenn sie nur auf einem privaten oder konspirativen Post klebt.
-- * Auf einen Post kommen nur eigene Sticker (Trigger), sonst ließe sich so die Datei einer anderen Person lesbar machen.
-- * Feature-Freischaltung: sticker, für alle an. Notaus: sticker sperrt Kollektionen und Sticker.
--
-- Ohne diese Migration zeigt die App keinen Sticker-Knopf. Läuft mehrfach ohne Fehler.

-- 1. Speicher
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stickers', 'stickers', false, 1048576, array['image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2. Kollektionen
create table if not exists public.sticker_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists sticker_collections_user_idx on public.sticker_collections (user_id, created_at);

alter table public.sticker_collections enable row level security;
drop policy if exists "Eigene Sticker-Kollektionen" on public.sticker_collections;
create policy "Eigene Sticker-Kollektionen" on public.sticker_collections for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.sticker_collections to authenticated;

-- 3. Sticker. Fremdschlüssel über (collection_id, user_id): Ein Sticker liegt nur in einer eigenen Kollektion.
create table if not exists public.stickers (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path text not null unique check (path ~ '^[0-9a-f-]{36}/[0-9a-z_-]{1,60}\.(png|webp)$'),
  created_at timestamptz not null default now(),
  constraint stickers_collection_fkey foreign key (collection_id, user_id)
    references public.sticker_collections (id, user_id) on delete cascade,
  -- Die Datei liegt im eigenen Ordner
  constraint stickers_own_folder check (split_part(path, '/', 1) = user_id::text)
);
create index if not exists stickers_collection_idx on public.stickers (collection_id, created_at);
create index if not exists stickers_user_idx on public.stickers (user_id);

alter table public.stickers enable row level security;
drop policy if exists "Eigene Sticker" on public.stickers;
create policy "Eigene Sticker" on public.stickers for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, delete on public.stickers to authenticated;

-- Grenzen: 20 Kollektionen je Person, 60 Sticker je Kollektion
create or replace function public.sticker_grenzen()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'sticker_collections' then
    if (select count(*) from public.sticker_collections where user_id = new.user_id) >= 20 then
      raise exception 'Höchstens 20 Sticker-Kollektionen' using errcode = 'P0001';
    end if;
  elsif (select count(*) from public.stickers where collection_id = new.collection_id) >= 60 then
    raise exception 'Höchstens 60 Sticker in einer Kollektion' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists sticker_collections_grenze on public.sticker_collections;
create trigger sticker_collections_grenze before insert on public.sticker_collections
  for each row execute function public.sticker_grenzen();
drop trigger if exists stickers_grenze on public.stickers;
create trigger stickers_grenze before insert on public.stickers
  for each row execute function public.sticker_grenzen();

-- 4. Sticker auf dem Foto eines Posts
alter table public.challenges add column if not exists stickers jsonb;
alter table public.challenges drop constraint if exists challenges_stickers_check;
alter table public.challenges add constraint challenges_stickers_check check (
  stickers is null
  or (jsonb_typeof(stickers) = 'array' and jsonb_array_length(stickers) <= 12 and octet_length(stickers::text) <= 4000)
);
create index if not exists challenges_stickers_idx on public.challenges using gin (stickers jsonb_path_ops)
  where stickers is not null;

-- Nur eigene Sticker, mit Werten im erlaubten Bereich
create or replace function public.challenge_stickers_pruefen()
returns trigger language plpgsql set search_path = '' as $$
declare
  s jsonb;
begin
  if new.stickers is null or new.stickers = coalesce(old.stickers, 'null'::jsonb) then return new; end if;
  for s in select * from jsonb_array_elements(new.stickers) loop
    if jsonb_typeof(s) <> 'object'
       or split_part(coalesce(s ->> 'path', ''), '/', 1) <> new.author_id::text
       or coalesce((s ->> 'x')::real, -1) not between 0 and 1
       or coalesce((s ->> 'y')::real, -1) not between 0 and 1
       or coalesce((s ->> 's')::real, -1) not between 0.05 and 1
       or coalesce((s ->> 'r')::real, 999) not between -180 and 180 then
      raise exception 'Sticker auf dem Foto ungültig' using errcode = '22023';
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists challenges_stickers_pruefen on public.challenges;
create trigger challenges_stickers_pruefen before insert or update of stickers on public.challenges
  for each row execute function public.challenge_stickers_pruefen();

-- 5. Wer darf eine Sticker-Datei lesen? Wer einen Post sehen darf, auf dem sie klebt (Regel „Challenges lesen“).
create or replace function public.can_read_sticker(p_name text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.challenges c
    where c.stickers @> jsonb_build_array(jsonb_build_object('path', p_name))
  );
$$;
revoke all on function public.can_read_sticker(text) from public, anon;
grant execute on function public.can_read_sticker(text) to authenticated;

-- 6. Regeln im Speicher
drop policy if exists "Sticker hochladen" on storage.objects;
create policy "Sticker hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Sticker lesen" on storage.objects;
create policy "Sticker lesen" on storage.objects for select to authenticated
  using (
    bucket_id = 'stickers'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.can_read_sticker(name))
  );

drop policy if exists "Eigene Sticker löschen" on storage.objects;
create policy "Eigene Sticker löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 7. Feature-Freischaltung (20261110001100): für alle an (AGENTS.md: nichts ist von Anfang an aus)
insert into public.features (key, name, description, default_on, note) values
  ('sticker', 'Eigene Sticker', 'Eigene Sticker-Kollektionen hochladen und Sticker auf das Foto eigener Posts kleben', true,
   'Für alle (Maria Arkadieff, 2026-12-10)')
on conflict (key) do nothing;

-- 8. Notaus (20261207000100)
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('sticker', 'Eigene Sticker', 'Sticker-Kollektionen anlegen und ansehen, Sticker hochladen',
     '{/sticker_collections,/stickers}')
  on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung, pfade = excluded.pfade;
end;
$$;
