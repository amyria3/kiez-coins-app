-- Prüft Migration 20261228000400_termin_anhaenge (Maria Arkadieff, 2026-12-28): Der Speicher für eingebettete Anhänge
-- ist privat und auf 10 MB je Datei begrenzt, niemand außer dem Server liest ihn, und das Aufräumen nennt genau die
-- alten Dateien und die von Personen ohne Kalender. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am
-- Ende zurückgerollt.
begin;

do $$ begin
  if not exists (select 1 from storage.buckets where id = 'kalender-anhaenge' and not public and file_size_limit = 10485760) then
    raise exception 'FAIL: Speicher kalender-anhaenge fehlt, ist öffentlich oder hat eine andere Grenze';
  end if;
end $$;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e300-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ta-a@test.local'),
 ('00000000-0000-4000-e300-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ta-b@test.local');
insert into public.routine_calendars (id, user_id, name, url) values
 ('00000000-0000-4000-e300-0000000000c1', '00000000-0000-4000-e300-00000000000a', 'Arbeit', 'https://example.org/a.ics');
insert into storage.objects (bucket_id, name, created_at) values
 ('kalender-anhaenge', '00000000-0000-4000-e300-00000000000a/neu', now()),
 ('kalender-anhaenge', '00000000-0000-4000-e300-00000000000a/alt', now() - interval '31 days'),
 ('kalender-anhaenge', '00000000-0000-4000-e300-00000000000b/ohne-kalender', now()),
 ('chat-anhaenge', '00000000-0000-4000-e300-00000000000b/fremd', now() - interval '90 days');

do $$
declare v text[] := array(select public.kalender_anhaenge_veraltet() order by 1);
begin
  if v <> array['00000000-0000-4000-e300-00000000000a/alt', '00000000-0000-4000-e300-00000000000b/ohne-kalender'] then
    raise exception 'FAIL: Aufräumen nennt %', v;
  end if;
end $$;

-- Angemeldete und Gäste: weder Aufräum-Funktion noch Dateien
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-e300-00000000000a","role":"authenticated"}', true);
do $$ begin
  perform public.kalender_anhaenge_veraltet();
  raise exception 'FAIL: Angemeldete dürfen aufräumen';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  if exists (select 1 from storage.objects where bucket_id = 'kalender-anhaenge') then
    raise exception 'FAIL: Angemeldete sehen Kalender-Anhänge, auch eigene';
  end if;
-- Lokal fehlt das Leserecht auf storage.objects ganz, bei Supabase filtert RLS: beides heißt „nichts zu sehen“
exception when insufficient_privilege then null;
end $$;
reset role;
set local role anon;
do $$ begin
  perform public.kalender_anhaenge_veraltet();
  raise exception 'FAIL: Gäste dürfen aufräumen';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
