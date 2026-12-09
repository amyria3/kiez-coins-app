-- Prüft Migration 20261209000800 (Maria Arkadieff, 09.12.2026): Funktionen geben nicht mehr heraus als die Tabellen.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

-- A gründet die Gruppe, B ist mit A befreundet, C ist fremd, D ist von A blockiert
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f800-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f8a@test.local'),
 ('00000000-0000-4000-f800-0000000000b1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f8b@test.local'),
 ('00000000-0000-4000-f800-0000000000c1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f8c@test.local'),
 ('00000000-0000-4000-f800-0000000000d1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f8d@test.local');
update public.profiles set handle = 'F8 ' || right(id::text, 2), ban_reason = 'Probe' where id::text like '00000000-0000-4000-f800-%';
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-f800-0000000000e1', 'F8 Offen', '00000000-0000-4000-f800-0000000000a1', 'F8GRUA'),
 ('00000000-0000-4000-f800-0000000000e2', 'F8 Anfrage', '00000000-0000-4000-f800-0000000000a1', 'F8GRUB'),
 ('00000000-0000-4000-f800-0000000000e3', 'F8 Geheim', '00000000-0000-4000-f800-0000000000a1', 'F8GRUC');
update public.groups set showcase_on = true where id::text like '00000000-0000-4000-f800-0000000000e%';
insert into public.showcases (id, group_id, name, slug, visibility) values
 ('00000000-0000-4000-f800-0000000000f1', '00000000-0000-4000-f800-0000000000e1', 'Prueflade Offen', 'prueflade-offen', 'public'),
 ('00000000-0000-4000-f800-0000000000f2', '00000000-0000-4000-f800-0000000000e2', 'Prueflade Anfrage', 'prueflade-anfrage', 'invite'),
 ('00000000-0000-4000-f800-0000000000f3', '00000000-0000-4000-f800-0000000000e3', 'Prueflade Geheim', 'prueflade-geheim', 'hidden');
insert into public.friendships (requester_id, addressee_id, status) values
 ('00000000-0000-4000-f800-0000000000a1', '00000000-0000-4000-f800-0000000000b1', 'accepted');
insert into public.blocks (blocker_id, blocked_id) values
 ('00000000-0000-4000-f800-0000000000a1', '00000000-0000-4000-f800-0000000000d1');
insert into public.challenges (id, author_id, type, title, location, deadline, visibility, image_path) values
 ('00000000-0000-4000-f800-000000000101', '00000000-0000-4000-f800-0000000000a1', 'photo', 'Offener Post', 'Hof', now() + interval '3 days', 'public', '00000000-0000-4000-f800-0000000000a1/1.jpg'),
 ('00000000-0000-4000-f800-000000000102', '00000000-0000-4000-f800-0000000000a1', 'photo', 'Privater Post', 'Hof', now() + interval '3 days', 'private', '00000000-0000-4000-f800-0000000000a1/2.jpg');
insert into public.likes (challenge_id, user_id) values
 ('00000000-0000-4000-f800-000000000101', '00000000-0000-4000-f800-0000000000b1'),
 ('00000000-0000-4000-f800-000000000102', '00000000-0000-4000-f800-0000000000b1');

set local role authenticated;

-- C, fremd
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-4000-f800-0000000000c1"}';
do $$
declare n int;
begin
  if public.showcase_online('00000000-0000-4000-f800-0000000000f1') then
    if not exists (select 1 from public.schaufenster_suche('Prueflade', 50) r where r.slug = 'prueflade-offen')
       or not exists (select 1 from public.schaufenster_suche('Prueflade', 50) r where r.slug = 'prueflade-anfrage') then
      raise exception 'FAIL: Suche findet Demokratisch oder Etwas exklusiver nicht';
    end if;
    if exists (select 1 from public.schaufenster_suche('Prueflade', 50) r where r.slug = 'prueflade-geheim') then
      raise exception 'FAIL: Suche findet ein konspiratives Schaufenster';
    end if;
  else
    raise notice 'Schaufenster lokal nicht online, Suche übersprungen';
  end if;

  begin
    perform public.are_friends('00000000-0000-4000-f800-0000000000a1', '00000000-0000-4000-f800-0000000000b1');
    raise exception 'FAIL: Fremde fragen Freundschaften anderer ab';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.is_blocked_between('00000000-0000-4000-f800-0000000000a1', '00000000-0000-4000-f800-0000000000d1');
    raise exception 'FAIL: Fremde fragen Blockierungen anderer ab';
  exception when insufficient_privilege then null;
  end;
  if public.are_friends_own('00000000-0000-4000-f800-0000000000a1', '00000000-0000-4000-f800-0000000000b1') then
    raise exception 'FAIL: are_friends_own antwortet für andere';
  end if;
  if public.is_blocked_between_own('00000000-0000-4000-f800-0000000000a1', '00000000-0000-4000-f800-0000000000d1') is not null then
    raise exception 'FAIL: is_blocked_between_own antwortet für andere';
  end if;

  select count(*) into n from public.challenge_likers('00000000-0000-4000-f800-000000000102');
  if n <> 0 then raise exception 'FAIL: Fremde sehen Likes eines privaten Posts'; end if;
  select count(*) into n from public.challenge_likers('00000000-0000-4000-f800-000000000101');
  if n <> 1 then raise exception 'FAIL: Likes eines offenen Posts fehlen (%)', n; end if;
  select count(*) into n from public.like_counts(array['00000000-0000-4000-f800-000000000101', '00000000-0000-4000-f800-000000000102']::uuid[]);
  if n <> 1 then raise exception 'FAIL: like_counts zählt private Posts mit (% Zeilen)', n; end if;

  begin
    perform ban_reason from public.profiles limit 1;
    raise exception 'FAIL: Sperrgrund für alle lesbar';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.profiles where handle like 'F8 %';
  if n <> 4 then raise exception 'FAIL: Profile nicht mehr lesbar (%)', n; end if;
end $$;

-- B, befreundet mit A: Nachricht schreiben und lesen geht weiter, den privaten Post (nicht geschickt) sieht B nicht
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-4000-f800-0000000000b1"}';
insert into public.messages (sender_id, recipient_id, body) values
 ('00000000-0000-4000-f800-0000000000b1', '00000000-0000-4000-f800-0000000000a1', 'Hallo');
do $$
declare n int;
begin
  if not public.are_friends_own('00000000-0000-4000-f800-0000000000b1', '00000000-0000-4000-f800-0000000000a1') then
    raise exception 'FAIL: eigene Freundschaft nicht erkannt';
  end if;
  select count(*) into n from public.messages where sender_id = '00000000-0000-4000-f800-0000000000b1';
  if n <> 1 then raise exception 'FAIL: eigene Nachricht nicht lesbar'; end if;
  select count(*) into n from public.challenge_likers('00000000-0000-4000-f800-000000000102');
  if n <> 0 then raise exception 'FAIL: Likes eines nicht geschickten privaten Posts sichtbar'; end if;
end $$;

-- C kann A keine Nachricht schreiben (nicht befreundet)
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-4000-f800-0000000000c1"}';
do $$ begin
  insert into public.messages (sender_id, recipient_id, body) values
   ('00000000-0000-4000-f800-0000000000c1', '00000000-0000-4000-f800-0000000000a1', 'Hallo');
  raise exception 'FAIL: Nachricht ohne Freundschaft';
exception when insufficient_privilege then null;
end $$;

-- D, von A blockiert: kein Lob an A, erfährt die eigene Blockierung wie bisher
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-4000-f800-0000000000d1"}';
do $$ begin
  if public.is_blocked_between_own('00000000-0000-4000-f800-0000000000d1', '00000000-0000-4000-f800-0000000000a1') is distinct from true then
    raise exception 'FAIL: eigene Blockierung nicht erkannt';
  end if;
  begin
    insert into public.praises (receiver_id) values ('00000000-0000-4000-f800-0000000000a1');
    raise exception 'FAIL: Lob trotz Blockierung';
  exception when insufficient_privilege then null;
  end;
end $$;

-- C lobt A: geht
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-4000-f800-0000000000c1"}';
insert into public.praises (receiver_id) values ('00000000-0000-4000-f800-0000000000a1');

-- A sieht die Likes am eigenen privaten Post
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-4000-f800-0000000000a1"}';
do $$
declare n int;
begin
  select count(*) into n from public.challenge_likers('00000000-0000-4000-f800-000000000102');
  if n <> 1 then raise exception 'FAIL: eigene Likes am privaten Post fehlen (%)', n; end if;
end $$;

reset role;
select 'funktionen_wie_tabellen: alles in Ordnung' as ergebnis;
rollback;
