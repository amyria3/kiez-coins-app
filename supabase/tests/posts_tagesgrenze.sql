-- Prüft die Tagesgrenze für Posts (Migration 20261222000400, Maria Arkadieff, 22.12.2026): höchstens 10 pro Tag,
-- ein Text in Teilen zählt einmal, andere Personen sind nicht betroffen. Bricht mit „FAIL: …“ ab, wird zurückgerollt.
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

-- Andere Person: nicht betroffen
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000b","role":"authenticated"}';
insert into public.challenges (author_id, type, title, location, deadline, status)
values ('00000000-0000-4000-e100-00000000000b', 'photo', 'Erster', 'Hof', now() + interval '3 days', 'draft');

select 'ok posts_tagesgrenze';
rollback;
