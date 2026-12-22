-- Videos in Posts (Maria Arkadieff, 2026-12-22): bis zu zwei Videos je Post, je höchstens 120 Sekunden, als Slides
-- wie die Fotos. Die Videodatei liegt nur 7 Tage bei KiezCoins, in Cloudflare R2 (Eimer `kiezcoins-videos`, EU,
-- Löschregel 7 Tage; Maria, 2026-11-22: „sie müssen bei uns nicht ewig gespeichert werden“). Danach zeigt der Slide
-- sein Standbild.
--
-- Das Standbild ist ein gewöhnliches Foto an seiner Stelle (`image_path` = Stelle 0, `extra_image_paths` = 1 und 2).
-- `videos` sagt, welche Stelle ein Video hat: [{"slot": 0, "key": "<user-id>/<uuid>.mp4", "until": "<ISO-Zeit>"}].
-- Den Link zum Abspielen gibt die Edge Function `videos` nur heraus, wer den Post lesen darf (RLS von challenges).
--
-- Läuft auch mehrfach ohne Fehler.

alter table public.challenges add column if not exists videos jsonb not null default '[]'::jsonb;

-- Höchstens zwei Videos, jede Stelle einmal, nur Dateien aus dem eigenen Ordner
create or replace function public.videos_ok(p_videos jsonb, p_author uuid)
returns boolean
language sql
immutable
set search_path to ''
as $function$
  select jsonb_typeof(p_videos) = 'array'
     and jsonb_array_length(p_videos) <= 2
     and not exists (
       select 1 from jsonb_array_elements(p_videos) v
        where jsonb_typeof(v) <> 'object'
           or coalesce(v ->> 'slot', '') !~ '^[0-2]$'
           or coalesce(v ->> 'key', '') !~ ('^' || p_author::text || '/[0-9a-f-]{36}\.(mp4|mov|webm)$')
           or coalesce(v ->> 'until', '') = ''
     )
     and (select count(distinct v ->> 'slot') from jsonb_array_elements(p_videos) v) = jsonb_array_length(p_videos);
$function$;

alter table public.challenges drop constraint if exists challenges_videos_ok;
alter table public.challenges add constraint challenges_videos_ok check (public.videos_ok(videos, author_id));

grant update (videos) on public.challenges to authenticated;

insert into public.features (key, name, description, default_on, note) values
  ('videos', 'Videos in Posts', 'Bis zu zwei Videos je Post, je höchstens 120 Sekunden, 7 Tage abspielbar', true,
   'Für alle (Maria Arkadieff, 2026-12-22)')
on conflict (key) do nothing;
