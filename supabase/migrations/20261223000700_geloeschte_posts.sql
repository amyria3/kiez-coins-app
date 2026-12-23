-- Was „löschen“ bei Posts heißt (Maria Arkadieff, 23.12.2026):
--
-- 1. Löschen legt den Post für 30 Tage in den Papierkorb (status deleted, deleted_at). Nur die Ersteller:in sieht ihn
--    dort und kann ihn wiederherstellen, wie bisher.
-- 2. Seine Fotos gehören ab dem Löschen in den privaten Speicher. Vorher lagen sie weiter im öffentlichen Eimer
--    `photos` und waren über ihre Adresse abrufbar. Die App kopiert sie beim Löschen unter neuen Namen nach
--    `photos-private` (syncChallengePhotos) und stellt die Pfade mit sync_challenge_photo_names bzw.
--    rename_challenge_photos um; beide fragen challenge_photos_private, darum zählt deleted hier als privat.
--    Beim Wiederherstellen ziehen die Fotos zurück, wenn der Post öffentlich ist.
-- 3. Nach 30 Tagen ist der Post endgültig weg, samt Kommentaren, Likes, Weiterpost-Zeilen und Rätsel (on delete
--    cascade). Die Fotos löscht danach die tägliche Funktion `fotos-aufraeumen`, weil keine Zeile mehr auf sie zeigt.
--    Ausnahme: Posts mit offener Meldung (challenge_reports.status = 'new') bleiben, bis die Meldung bearbeitet ist.
-- „Endgültig löschen“ in der App bleibt sofort.

create or replace function public.challenge_photos_private(c public.challenges)
returns boolean
language sql
stable
set search_path = ''
as $$
  select c.visibility = 'private' or c.group_id is not null or coalesce(c.very_private, false) or c.status = 'deleted';
$$;
revoke execute on function public.challenge_photos_private(public.challenges) from public, anon, authenticated;

create or replace function public.purge_old_deleted_challenges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.challenges c
   where c.status = 'deleted'
     and c.deleted_at < now() - interval '30 days'
     and not exists (select 1 from public.challenge_reports r where r.challenge_id = c.id and r.status = 'new');
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.purge_old_deleted_challenges() from public, anon, authenticated;

-- Täglich nachts, vor `fotos-aufraeumen`; cron.schedule ersetzt einen Auftrag mit demselben Namen
select cron.schedule('geloeschte-posts-endgueltig', '10 3 * * *', 'select public.purge_old_deleted_challenges()');
