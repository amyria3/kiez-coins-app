-- KiezCoins-Sticker für alle (Maria Arkadieff, 2026-12-27: Paket 1 der Werbe-Sticker „für WhatsApp und für KiezCoins“,
-- auf der Karte „Für alle in der App“ gewählt). Bisher gab es nur eigene Kollektionen (20261210000200).
--
-- * kiezcoins_stickers: gemeinsame Kollektionen, die jede angemeldete Person sieht und aufkleben kann. Pflegen nur über
--   die Datenbank (service_role), nicht aus der App.
-- * Dateien im selben privaten Speicher `stickers`, Ordner `kiezcoins/`. Lesen dürfen alle Angemeldeten: Es ist Werbung,
--   nichts daran ist privat.
-- * Auf Posts (Foto, Rätselblatt) dürfen neben eigenen Stickern auch diese kleben (Prüfung Stand 20261212000100).
-- Läuft mehrfach ohne Fehler.

-- 1. Tabelle
create table if not exists public.kiezcoins_stickers (
  id uuid primary key default gen_random_uuid(),
  collection text not null default 'KiezCoins' check (char_length(btrim(collection)) between 1 and 40),
  path text not null unique check (path ~ '^kiezcoins/[0-9a-z_-]{1,60}\.(png|webp)$'),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists kiezcoins_stickers_sort_idx on public.kiezcoins_stickers (collection, sort);

alter table public.kiezcoins_stickers enable row level security;
drop policy if exists "KiezCoins-Sticker lesen" on public.kiezcoins_stickers;
create policy "KiezCoins-Sticker lesen" on public.kiezcoins_stickers for select to authenticated using (true);
revoke all on public.kiezcoins_stickers from anon, authenticated;
grant select on public.kiezcoins_stickers to authenticated;

-- 2. Dateien lesen
drop policy if exists "KiezCoins-Sticker-Dateien lesen" on storage.objects;
create policy "KiezCoins-Sticker-Dateien lesen" on storage.objects for select to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = 'kiezcoins');

-- 3. Prüfung der Sticker auf Posts: eigene oder KiezCoins-Sticker
create or replace function public.challenge_stickers_pruefen()
returns trigger language plpgsql set search_path = '' as $$
declare
  s jsonb;
  list jsonb;
begin
  foreach list in array array[
    case when new.stickers is distinct from (case when tg_op = 'UPDATE' then old.stickers end) then new.stickers end,
    case when new.riddle_question_stickers is distinct from (case when tg_op = 'UPDATE' then old.riddle_question_stickers end)
         then new.riddle_question_stickers end
  ] loop
    if list is null then continue; end if;
    for s in select * from jsonb_array_elements(list) loop
      if jsonb_typeof(s) <> 'object'
         or not (
           split_part(coalesce(s ->> 'path', ''), '/', 1) = new.author_id::text
           or exists (select 1 from public.kiezcoins_stickers k where k.path = s ->> 'path')
         )
         or coalesce((s ->> 'x')::real, -1) not between 0 and 1
         or coalesce((s ->> 'y')::real, -1) not between 0 and 1
         or coalesce((s ->> 's')::real, -1) not between 0.05 and 1
         or coalesce((s ->> 'r')::real, 999) not between -180 and 180 then
        raise exception 'Sticker ungültig' using errcode = '22023';
      end if;
    end loop;
  end loop;
  return new;
end;
$$;
