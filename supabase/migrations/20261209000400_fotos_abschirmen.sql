-- Fotos konspirativer Gruppen und nicht öffentlicher Schaufenster abschirmen (Daria, 09.12.2026: „Fotos oder Posts
-- oder Namen aus konspirativen Gruppen dürfen auf keinen Fall irgendwo abrufbar sein.“).
--
-- 1. Bilder von Schaufenstern im privaten Speicher lesen dürfen (die App legt sie dort ab, src/data/photoPaths.ts,
--    isPrivateShowcasePhoto): Logo, Titelbild und Terminbilder nur, wer das Schaufenster sehen darf
--    (can_see_showcase: Mitglieder der Gruppe, bei „Demokratisch“ alle, sonst angenommene Follower des Schaufensters).
--    Die Fragen nach Posts und Kommentaren bleiben, wie sie sind; die Funktion läuft mit den Rechten der Person, die
--    fragt, also entscheidet dort weiter die RLS von challenges und comments.
-- 2. Täglich verwaiste Fotos löschen: Edge Function `fotos-aufraeumen` (am 09.12. ausgerollt und einmal gelaufen,
--    28 Dateien gelöscht). Wird ein Post, ein Konto oder ein Schaufenster gelöscht oder ein Bild ersetzt, bleibt
--    sonst die Datei liegen, im Eimer `photos` für alle mit der Adresse abrufbar.
--
-- Läuft auch mehrfach ohne Fehler.

create or replace function public.can_read_private_photo(p_name text)
returns boolean
language sql
stable
set search_path to ''
as $function$
  select exists (select 1 from public.challenges c where c.image_path = p_name)
      or exists (select 1 from public.challenges c where c.image_after_path = p_name)
      or exists (select 1 from public.challenges c where c.image_before_path = p_name)
      or exists (select 1 from public.challenges c where c.report_photo_path = p_name)
      or exists (select 1 from public.challenges c where p_name = any (c.extra_image_paths))
      or exists (select 1 from public.comments k where k.image_path = p_name)
      or exists (select 1 from public.showcases s
                  where p_name in (s.logo_path, s.cover_path) and public.can_see_showcase(s.id))
      or exists (select 1 from public.showcase_events e
                  where e.image_path = p_name and public.can_see_showcase(e.showcase_id));
$function$;

revoke all on function public.can_read_private_photo(text) from public, anon;
grant execute on function public.can_read_private_photo(text) to authenticated;

-- Schneller Abgleich der Pfade
create index if not exists showcases_logo_path_idx on public.showcases (logo_path) where logo_path is not null;
create index if not exists showcases_cover_path_idx on public.showcases (cover_path) where cover_path is not null;
create index if not exists showcase_events_image_path_idx on public.showcase_events (image_path) where image_path is not null;

-- Täglich um 4:15 Uhr (UTC) aufräumen. Ohne Schlüssel, wie push: Die Funktion nennt nur Zahlen und löscht nur Dateien,
-- auf die keine Zeile mehr zeigt und die älter als 24 Stunden sind.
select cron.unschedule('fotos-aufraeumen') where exists (select 1 from cron.job where jobname = 'fotos-aufraeumen');
select cron.schedule(
  'fotos-aufraeumen',
  '15 4 * * *',
  $cron$
  select net.http_post(
    url := 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/fotos-aufraeumen',
    body := '{"loeschen": true}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);
