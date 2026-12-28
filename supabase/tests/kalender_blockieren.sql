-- Prüft Blockieren im gemeinsamen Kalender (Migration 20261229000100, Maria Arkadieff, 2026-12-28): Wer blockiert und
-- wer blockiert wurde, sehen voneinander keine Einträge, Antworten und Freigaben mehr; Einträge der übrigen bleiben.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e300-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ba@test.local'),
 ('00000000-0000-4000-e300-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bb@test.local'),
 ('00000000-0000-4000-e300-00000000000c','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bc@test.local');
update public.profiles set handle = 'Block A' where id = '00000000-0000-4000-e300-00000000000a';
update public.profiles set handle = 'Block B' where id = '00000000-0000-4000-e300-00000000000b';
update public.profiles set handle = 'Block C' where id = '00000000-0000-4000-e300-00000000000c';
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-e300-0000000000f1', 'Haus', '00000000-0000-4000-e300-00000000000a', 'BLOCKH');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-e300-0000000000f1', '00000000-0000-4000-e300-00000000000a', 'founder'),
 ('00000000-0000-4000-e300-0000000000f1', '00000000-0000-4000-e300-00000000000b', 'member'),
 ('00000000-0000-4000-e300-0000000000f1', '00000000-0000-4000-e300-00000000000c', 'member')
on conflict (group_id, user_id) do nothing;
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e300-00000000000a","role":"authenticated"}';
insert into t_ids values ('a', public.save_group_entry(null, '00000000-0000-4000-e300-0000000000f1',
  jsonb_build_object('want', 'Elternabend', 'on_date', current_date + 2, 'at_time', '19:30'), null));
select public.share_my_calendar('00000000-0000-4000-e300-0000000000f1', 'titles');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e300-00000000000b","role":"authenticated"}';
insert into t_ids values ('b', public.save_group_entry(null, '00000000-0000-4000-e300-0000000000f1',
  jsonb_build_object('want', 'Fahrrad reparieren', 'on_date', current_date + 3, 'at_time', '10:00'), null));
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e300-00000000000c","role":"authenticated"}';
insert into t_ids values ('c', public.save_group_entry(null, '00000000-0000-4000-e300-0000000000f1',
  jsonb_build_object('want', 'Hoffest', 'on_date', current_date + 4, 'at_time', '15:00'),
  array['00000000-0000-4000-e300-00000000000a', '00000000-0000-4000-e300-00000000000b']::uuid[]));

-- A blockiert B
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e300-00000000000a","role":"authenticated"}';
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-4000-e300-00000000000a', '00000000-0000-4000-e300-00000000000b');

do $$ begin
  if (select string_agg(want, ',' order by want) from public.group_entries where group_id = '00000000-0000-4000-e300-0000000000f1')
       is distinct from 'Elternabend,Hoffest' then
    raise exception 'FAIL: A sieht %', (select string_agg(want, ',') from public.group_entries);
  end if;
  if exists (select 1 from public.group_entry_people where user_id = '00000000-0000-4000-e300-00000000000b') then
    raise exception 'FAIL: A sieht die Antwort von B';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-e300-00000000000b","role":"authenticated"}';
do $$
declare a uuid := (select id from t_ids where k = 'a'); c uuid := (select id from t_ids where k = 'c'); n uuid;
begin
  if (select string_agg(want, ',' order by want) from public.group_entries where group_id = '00000000-0000-4000-e300-0000000000f1')
       is distinct from 'Fahrrad reparieren,Hoffest' then
    raise exception 'FAIL: B sieht %', (select string_agg(want, ',') from public.group_entries);
  end if;
  if exists (select 1 from public.group_entry_people where user_id = '00000000-0000-4000-e300-00000000000a') then
    raise exception 'FAIL: B sieht die Antwort von A';
  end if;
  if exists (select 1 from public.calendar_shares where user_id = '00000000-0000-4000-e300-00000000000a') then
    raise exception 'FAIL: B sieht die Freigabe von A';
  end if;
  begin perform public.answer_group_entry(a, 'yes'); raise exception 'FAIL: B antwortet auf Eintrag von A';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.set_group_entry_done(a, current_date + 2, true); raise exception 'FAIL: B hakt Eintrag von A ab';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.save_group_entry(a, null, '{"want":"x"}'::jsonb, null); raise exception 'FAIL: B ändert Eintrag von A';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform public.delete_group_entry(a);
  -- B ändert den Eintrag von C und schickt nur sich selbst mit: A bleibt dabei
  perform public.save_group_entry(c, null, jsonb_build_object('want', 'Hoffest', 'on_date', current_date + 4, 'at_time', '16:00'),
    array['00000000-0000-4000-e300-00000000000b']::uuid[]);
  -- B trägt A ein: A kommt nicht dazu
  n := public.save_group_entry(null, '00000000-0000-4000-e300-0000000000f1', jsonb_build_object('want', 'Keller'),
    array['00000000-0000-4000-e300-00000000000a']::uuid[]);
  insert into t_ids values ('n', n);
end $$;

reset role;
do $$ begin
  if not exists (select 1 from public.group_entries where id = (select id from t_ids where k = 'a')) then
    raise exception 'FAIL: B hat den Eintrag von A gelöscht';
  end if;
  if not exists (select 1 from public.group_entry_people where entry_id = (select id from t_ids where k = 'c')
                   and user_id = '00000000-0000-4000-e300-00000000000a') then
    raise exception 'FAIL: B hat A aus „Wer ist dabei“ geworfen';
  end if;
  if exists (select 1 from public.group_entry_people where entry_id = (select id from t_ids where k = 'n')) then
    raise exception 'FAIL: B konnte A eintragen';
  end if;
  if exists (select 1 from public.group_entries_open_on('00000000-0000-4000-e300-00000000000a', 'Europe/Berlin', current_date + 3)) then
    raise exception 'FAIL: Tagesplan von A enthält den Eintrag von B';
  end if;
  if not exists (select 1 from public.group_entries_open_on('00000000-0000-4000-e300-00000000000c', 'Europe/Berlin', current_date + 3)) then
    raise exception 'FAIL: C fehlt der Eintrag von B im Tagesplan';
  end if;
end $$;

-- C sieht weiter alles
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e300-00000000000c","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.group_entries where group_id = '00000000-0000-4000-e300-0000000000f1') <> 4 then
    raise exception 'FAIL: C sieht nicht alle Einträge';
  end if;
  if (select count(*) from public.group_entry_people where entry_id = (select id from t_ids where k = 'c')) <> 2 then
    raise exception 'FAIL: C sieht nicht beide Antworten beim Hoffest';
  end if;
end $$;

-- Aufheben: B sieht den Eintrag von A wieder
reset role;
delete from public.blocks where blocker_id = '00000000-0000-4000-e300-00000000000a';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e300-00000000000b","role":"authenticated"}';
do $$ begin
  if not exists (select 1 from public.group_entries where want = 'Elternabend') then
    raise exception 'FAIL: Nach dem Aufheben fehlt B der Eintrag von A';
  end if;
end $$;

reset role;
select 'kalender_blockieren: alles grün';
rollback;
