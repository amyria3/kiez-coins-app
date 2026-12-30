-- Prüft Migration 20261230012000_gruppen_push_grenze mit dem Test von 20261228003000_kalender_schutz (unverändert kopiert).
-- Prüft den Schutz der gemeinsamen Kalender (Migration 20261228003000, 2026-12-28): Mitteilungen von Mitglied zu
-- Mitglied höchstens einmal je Stunde, Blockieren verbirgt den freigegebenen Kalender. Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e200-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','sa@test.local'),
 ('00000000-0000-4000-e200-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','sb@test.local');
update public.profiles set handle = 'Schutz A' where id = '00000000-0000-4000-e200-00000000000a';
update public.profiles set handle = 'Schutz B' where id = '00000000-0000-4000-e200-00000000000b';
insert into public.profile_settings (user_id, time_zone) values
 ('00000000-0000-4000-e200-00000000000a', 'Europe/Berlin'), ('00000000-0000-4000-e200-00000000000b', 'Europe/Berlin')
on conflict (user_id) do update set time_zone = 'Europe/Berlin', push = true, push_reminders = true;
insert into public.push_subscriptions (user_id, kind, endpoint, p256dh, auth) values
 ('00000000-0000-4000-e200-00000000000a', 'web', 'https://push.example/sa', 'k', 'a'),
 ('00000000-0000-4000-e200-00000000000b', 'web', 'https://push.example/sb', 'k', 'a');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-e200-0000000000f1', 'WG', '00000000-0000-4000-e200-00000000000a', 'SCHUTZ');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-e200-0000000000f1', '00000000-0000-4000-e200-00000000000a', 'founder'),
 ('00000000-0000-4000-e200-0000000000f1', '00000000-0000-4000-e200-00000000000b', 'member')
on conflict (group_id, user_id) do nothing;
insert into public.reminders (user_id, want, on_date, at_time) values
 ('00000000-0000-4000-e200-00000000000b', 'arzt', current_date + 1, '10:00');
delete from public.push_outbox where user_id in ('00000000-0000-4000-e200-00000000000a', '00000000-0000-4000-e200-00000000000b');

-- A wählt B bei „Wer ist dabei?“ an, ab und wieder an (live gespeichert): B bekommt eine Mitteilung, nicht zwei
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000a","role":"authenticated"}';
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
insert into t_ids values ('e', public.save_group_entry(null, '00000000-0000-4000-e200-0000000000f1',
  jsonb_build_object('want', 'Putzen', 'on_date', current_date + 2, 'at_time', '11:00'), array['00000000-0000-4000-e200-00000000000b']::uuid[]));
select public.save_group_entry((select id from t_ids where k = 'e'), null, jsonb_build_object('want', 'Putzen', 'on_date', current_date + 2, 'at_time', '11:00'), array[]::uuid[]);
select public.save_group_entry((select id from t_ids where k = 'e'), null, jsonb_build_object('want', 'Putzen', 'on_date', current_date + 2, 'at_time', '11:00'), array['00000000-0000-4000-e200-00000000000b']::uuid[]);

-- B sagt ab, zu, ab: A erfährt einmal, dass B nicht kann
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000b","role":"authenticated"}';
select public.answer_group_entry((select id from t_ids where k = 'e'), 'no');
select public.answer_group_entry((select id from t_ids where k = 'e'), 'yes');
select public.answer_group_entry((select id from t_ids where k = 'e'), 'no');
select public.share_my_calendar('00000000-0000-4000-e200-0000000000f1', 'titles');

reset role;
do $$ begin
  if (select count(*) from public.push_outbox where user_id = '00000000-0000-4000-e200-00000000000b' and title = 'Schutz A hat Dich eingetragen') <> 1 then
    raise exception 'FAIL: An- und Abwählen schickt mehr als eine Mitteilung';
  end if;
  if (select count(*) from public.push_outbox where user_id = '00000000-0000-4000-e200-00000000000a' and title = 'Schutz B kann nicht') <> 1 then
    raise exception 'FAIL: Hin und Her bei der Antwort schickt mehr als eine Mitteilung';
  end if;
end $$;

-- A sieht Bs freigegebenen Termin, bis B A blockiert
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000a","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.calendar_busy(current_date, current_date + 3) where title = 'Arzt') <> 1 then
    raise exception 'FAIL: Freigegebener Termin fehlt';
  end if;
end $$;
reset role;
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-4000-e200-00000000000b', '00000000-0000-4000-e200-00000000000a');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000a","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.calendar_busy(current_date, current_date + 3)) then
    raise exception 'FAIL: Blockiert, aber Kalender weiter sichtbar';
  end if;
end $$;

rollback;
