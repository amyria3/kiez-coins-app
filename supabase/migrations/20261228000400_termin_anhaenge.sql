-- Eingebettete Anhänge importierter Termine (Maria Arkadieff, 2026-12-28: „Es sollen keine Informationen verloren
-- gehen“). Google und iCloud schicken Anhänge als Link, Outlook packt die Datei manchmal direkt in den Termin
-- (ATTACH;VALUE=BINARY). Solche Dateien legt die Edge Function `kalender` hier ab und gibt der App einen Link, der nach
-- 7 Tagen abläuft.
--
-- 1. Speicher `kalender-anhaenge`, privat, je Datei höchstens 10 MB. Pfad `<user-id>/<sha256>`: dieselbe Datei liegt je
--    Person nur einmal da, auch wenn sie an vielen Terminen einer Serie hängt.
-- 2. Keine Regeln für Gäste und Angemeldete: Nur der Server (Service-Role) schreibt und liest. Die Person bekommt die
--    Datei nur über den Link aus `kalender`, und `kalender` gibt Links nur zu ihren eigenen Kalendern heraus.
-- 3. Aufräumen beim Abgleich (`kalender` sync): `kalender_anhaenge_veraltet` nennt Dateien, die älter als 30 Tage sind
--    oder deren Person keinen Kalender mehr eingebunden hat (auch gelöschte Konten). Hängt die Datei noch an einem
--    Termin, legt `kalender` sie beim nächsten Abruf neu ab.
--
-- Voraussetzung: 20261110000300_kalender (routine_calendars). Läuft auch mehrfach ohne Fehler.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kalender-anhaenge', 'kalender-anhaenge', false, 10485760, null)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = null;

create or replace function public.kalender_anhaenge_veraltet()
returns setof text language sql stable security definer set search_path = '' as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'kalender-anhaenge'
    and (
      o.created_at < now() - interval '30 days'
      or not exists (select 1 from public.routine_calendars c where c.user_id::text = split_part(o.name, '/', 1))
    )
  limit 1000;
$$;
comment on function public.kalender_anhaenge_veraltet() is
  'Dateien im Speicher kalender-anhaenge, die weg können: älter als 30 Tage oder ohne eingebundenen Kalender der Person. Nur für den Server (Edge Function kalender).';
revoke all on function public.kalender_anhaenge_veraltet() from public, anon, authenticated;
grant execute on function public.kalender_anhaenge_veraltet() to service_role;
