-- Bildunterschrift je Foto (Maria Arkadieff, 2026-12-23): Ein Post „Nur ein Bild“ mit bis zu drei Fotos hat einen
-- Text für alle und dazu optional eine kurze Unterschrift je Foto. Die Ansicht zeigt sie unter dem Foto, sie wechselt
-- beim Blättern. Weiterposten schickt sie mit (Telegram und Facebook je Foto, BlueSky und Mastodon als
-- Bildbeschreibung, Instagram nummeriert am Ende des Texts).
--
-- `photo_captions` steht in der Reihenfolge der Fotos: Stelle 0 = `image_path`, 1 und 2 = `extra_image_paths`.
-- Leere Einträge heißen: dieses Foto hat keine Unterschrift. Höchstens 3 Einträge, je höchstens 200 Zeichen.
--
-- Läuft auch mehrfach ohne Fehler.

alter table public.challenges add column if not exists photo_captions text[] not null default '{}';

create or replace function public.photo_captions_ok(p_captions text[])
returns boolean
language sql
immutable
set search_path to ''
as $function$
  select coalesce(cardinality(p_captions), 0) <= 3
     and not exists (select 1 from unnest(p_captions) c where c is null or char_length(c) > 200);
$function$;

alter table public.challenges drop constraint if exists challenges_photo_captions_ok;
alter table public.challenges add constraint challenges_photo_captions_ok check (public.photo_captions_ok(photo_captions));

-- Entwürfe dürfen die Unterschriften ändern (wie Titel und Foto)
grant update (photo_captions) on public.challenges to authenticated;
