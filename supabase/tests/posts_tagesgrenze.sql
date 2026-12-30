-- Prüft die Tagesgrenze für Posts (Migrationen 20261222000400 und 20261223001000, Maria Arkadieff): höchstens 10
-- stehende Posts pro Tag, zusammen mit gelöschten höchstens 20, ein Text in Teilen zählt einmal, andere Personen sind nicht betroffen. Bricht mit „FAIL: …“ ab, wird zurückgerollt.
begin;
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e100-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','g1@test.local'),
 ('00000000-0000-4000-e100-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','g2@test.local');
update public.profiles set handle = 'Grenze A', kiez = 'Schönefeld, Leipzig' where id = '00000000-0000-4000-e100-00000000000a';
update public.profiles set handle = 'Grenze B', kiez = 'Schönefeld, Leipzig' where id = '00000000-0000-4000-e100-00000000000b';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000a","role":"authenticated"}';
-- Ein Text in drei Teilen zählt als ein Post
insert into public.challenges (author_id, type, title, location, deadline, status, pages, series_part, series_count)
select '00000000-0000-4000-e100-00000000000a', 'photo', 'Teil', 'Hof', now() + interval '3 days', 'draft', array['Text'], p, 3
from generate_series(3, 1, -1) p;
-- Neun weitere Entwürfe: zusammen 10
insert into public.challenges (author_id, type, title, location, deadline, status)
select '00000000-0000-4000-e100-00000000000a', 'photo', 'Post ' || n, 'Hof', now() + interval '3 days', 'draft'
from generate_series(1, 9) n;

do $$ begin
  insert into public.challenges (author_id, type, title, location, deadline, status)
  values ('00000000-0000-4000-e100-00000000000a', 'photo', 'Elfter', 'Hof', now() + interval '3 days', 'draft');
  raise exception 'FAIL: elfter Post angenommen';
exception when sqlstate 'P0001' then
  if sqlerrm like 'FAIL%' then raise; end if;
end $$;

-- Gelöschte zählen getrennt: zehn löschen, dann gehen wieder zehn. Gelöscht wird wie in `delete_challenge` (security
-- definer); direkt darf authenticated challenges nicht ändern (20261019000200_rls), darum hier ohne Rolle (2026-12-30)
reset role;
update public.challenges set status = 'deleted', deleted_at = now()
where author_id = '00000000-0000-4000-e100-00000000000a' and title like 'Post %';
update public.challenges set status = 'deleted', deleted_at = now()
where author_id = '00000000-0000-4000-e100-00000000000a' and title = 'Teil';
set local role authenticated;
insert into public.challenges (author_id, type, title, location, deadline, status)
select '00000000-0000-4000-e100-00000000000a', 'photo', 'Neu ' || n, 'Hof', now() + interval '3 days', 'draft'
from generate_series(1, 10) n;
do $$ begin
  insert into public.challenges (author_id, type, title, location, deadline, status)
  values ('00000000-0000-4000-e100-00000000000a', 'photo', 'Elfter neu', 'Hof', now() + interval '3 days', 'draft');
  raise exception 'FAIL: elfter stehender Post angenommen';
exception when sqlstate 'P0001' then
  if sqlerrm like 'FAIL%' then raise; end if;
end $$;
-- 10 stehen, 11 gelöscht: zusammen über 20, also kein weiterer Post
reset role;
update public.challenges set status = 'deleted', deleted_at = now()
where author_id = '00000000-0000-4000-e100-00000000000a' and title = 'Neu 1';
set local role authenticated;
do $$ begin
  insert into public.challenges (author_id, type, title, location, deadline, status)
  values ('00000000-0000-4000-e100-00000000000a', 'photo', 'Nach Löschen', 'Hof', now() + interval '3 days', 'draft');
  raise exception 'FAIL: Post trotz 10 gelöschten angenommen';
exception when sqlstate 'P0001' then
  if sqlerrm like 'FAIL%' then raise; end if;
end $$;

-- Andere Person: nicht betroffen
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000b","role":"authenticated"}';
insert into public.challenges (author_id, type, title, location, deadline, status)
values ('00000000-0000-4000-e100-00000000000b', 'photo', 'Erster', 'Hof', now() + interval '3 days', 'draft');

select 'ok posts_tagesgrenze';
rollback;
