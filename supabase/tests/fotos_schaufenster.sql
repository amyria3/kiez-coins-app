-- Prüft, wer Bilder eines Schaufensters im privaten Speicher lesen darf (Migration 20261209000300, Daria, 09.12.2026:
-- Fotos konspirativer Gruppen nirgends abrufbar). Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird
-- zurückgerollt. Ausführen mit supabase/tests/lokal/pruefen.sh oder im SQL-Editor.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f900-00000000009a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f9a@test.local'),
 ('00000000-0000-4000-f900-00000000009b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f9b@test.local'),
 ('00000000-0000-4000-f900-00000000009f','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f9f@test.local');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-f900-00000000009d', 'Hinterhof', '00000000-0000-4000-f900-00000000009a', 'HOFF9X');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-f900-00000000009d', '00000000-0000-4000-f900-00000000009a', 'founder'),
 ('00000000-0000-4000-f900-00000000009d', '00000000-0000-4000-f900-00000000009b', 'member') on conflict do nothing;
insert into public.showcases (id, group_id, name, slug, visibility, logo_path, cover_path) values
 ('00000000-0000-4000-f900-00000000009e', '00000000-0000-4000-f900-00000000009d', 'Hinterhof', 'hinterhof-f9', 'hidden',
  '00000000-0000-4000-f900-00000000009a/p_logo.jpg', '00000000-0000-4000-f900-00000000009a/p_cover.jpg');
insert into public.showcase_events (showcase_id, author_id, title, starts_at, image_path) values
 ('00000000-0000-4000-f900-00000000009e', '00000000-0000-4000-f900-00000000009a', 'Treffen', now() + interval '1 day', '00000000-0000-4000-f900-00000000009a/p_termin.jpg');

set local role authenticated;
-- Mitglied B sieht alle drei Bilder
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f900-00000000009b","role":"authenticated"}';
do $$ begin
  if not public.can_read_private_photo('00000000-0000-4000-f900-00000000009a/p_logo.jpg') then raise exception 'FAIL: Mitglied liest Logo nicht'; end if;
  if not public.can_read_private_photo('00000000-0000-4000-f900-00000000009a/p_cover.jpg') then raise exception 'FAIL: Mitglied liest Titelbild nicht'; end if;
  if not public.can_read_private_photo('00000000-0000-4000-f900-00000000009a/p_termin.jpg') then raise exception 'FAIL: Mitglied liest Terminbild nicht'; end if;
end $$;
-- Fremde Person F sieht keins, auch wenn sie die Pfade kennt
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f900-00000000009f","role":"authenticated"}';
do $$ begin
  if public.can_read_private_photo('00000000-0000-4000-f900-00000000009a/p_logo.jpg') then raise exception 'FAIL: Fremde lesen Logo eines konspirativen Schaufensters'; end if;
  if public.can_read_private_photo('00000000-0000-4000-f900-00000000009a/p_cover.jpg') then raise exception 'FAIL: Fremde lesen Titelbild'; end if;
  if public.can_read_private_photo('00000000-0000-4000-f900-00000000009a/p_termin.jpg') then raise exception 'FAIL: Fremde lesen Terminbild'; end if;
end $$;
-- Ohne Anmeldung gibt es die Prüfung gar nicht
reset role;
do $$ begin
  if has_function_privilege('anon', 'public.can_read_private_photo(text)', 'execute') then raise exception 'FAIL: anon darf can_read_private_photo aufrufen'; end if;
end $$;

select 'fotos_schaufenster: alles in Ordnung' as ergebnis;
rollback;
