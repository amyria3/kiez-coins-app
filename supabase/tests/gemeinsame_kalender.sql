-- Prüft gemeinsame Kalender (Migration 20261228000200, Maria Arkadieff, 2026-12-28): wer sieht, wer schreibt, „Bin dabei“,
-- Freigabe ohne Titel, jede Person bekommt ihre Erinnerung, Austritt nimmt alles weg. Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e100-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ka@test.local'),
 ('00000000-0000-4000-e100-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','kb@test.local'),
 ('00000000-0000-4000-e100-00000000000c','00000000-0000-0000-0000-000000000000','authenticated','authenticated','kc@test.local');
update public.profiles set handle = 'Kal A' where id = '00000000-0000-4000-e100-00000000000a';
update public.profiles set handle = 'Kal B' where id = '00000000-0000-4000-e100-00000000000b';
update public.profiles set handle = 'Kal C' where id = '00000000-0000-4000-e100-00000000000c';
insert into public.profile_settings (user_id, time_zone) values
 ('00000000-0000-4000-e100-00000000000a', 'Europe/Berlin'), ('00000000-0000-4000-e100-00000000000b', 'Europe/Berlin')
on conflict (user_id) do update set time_zone = 'Europe/Berlin', push = true, push_reminders = true;
insert into public.push_subscriptions (user_id, kind, endpoint, p256dh, auth) values
 ('00000000-0000-4000-e100-00000000000a', 'web', 'https://push.example/ka', 'k', 'a'),
 ('00000000-0000-4000-e100-00000000000b', 'web', 'https://push.example/kb', 'k', 'a');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-e100-0000000000f1', 'Familie', '00000000-0000-4000-e100-00000000000a', 'KALFAM');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-e100-0000000000f1', '00000000-0000-4000-e100-00000000000a', 'founder'),
 ('00000000-0000-4000-e100-0000000000f1', '00000000-0000-4000-e100-00000000000b', 'member')
on conflict (group_id, user_id) do nothing;
-- Eigener Termin von A morgen um 10:00, für „Nur ansehen“
insert into public.reminders (id, user_id, want, on_date, at_time) values
 ('00000000-0000-4000-e100-0000000000a1', '00000000-0000-4000-e100-00000000000a', 'zahnarzt', current_date + 1, '10:00');

do $$ begin
  if not (select calendar_on from public.groups where id = '00000000-0000-4000-e100-0000000000f1') then
    raise exception 'FAIL: Neue Gruppe hat keinen Kalender';
  end if;
end $$;

-- Beitritt schickt schon „Einladung angenommen“ (push_on_group_member); die zählt hier nicht
delete from public.push_outbox where user_id in ('00000000-0000-4000-e100-00000000000a', '00000000-0000-4000-e100-00000000000b');

-- A trägt „Elternabend“ übermorgen um 19:30 ein, mit B
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000a","role":"authenticated"}';
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
insert into t_ids values ('eltern', public.save_group_entry(null, '00000000-0000-4000-e100-0000000000f1',
  jsonb_build_object('want', 'Elternabend', 'on_date', current_date + 2, 'at_time', '19:30', 'place', 'Schule'),
  array['00000000-0000-4000-e100-00000000000b']::uuid[]));
-- Und „Müll rausbringen“ jeden Tag um 18:30, ohne Zuordnung
insert into t_ids values ('muell', public.save_group_entry(null, '00000000-0000-4000-e100-0000000000f1',
  jsonb_build_object('want', 'Müll rausbringen', 'weekdays', jsonb_build_array(1, 2, 3, 4, 5, 6, 7), 'at_time', '18:30'), null));
select public.share_my_calendar('00000000-0000-4000-e100-0000000000f1', 'busy');

reset role;
do $$ begin
  if (select count(*) from public.push_outbox where user_id = '00000000-0000-4000-e100-00000000000b'
        and title = 'Kal A hat Dich eingetragen' and body like '„Elternabend, %um 19:30“. Bist Du dabei?') <> 1 then
    raise exception 'FAIL: B erfährt nicht, dass A B eingetragen hat';
  end if;
  if exists (select 1 from public.push_outbox where user_id = '00000000-0000-4000-e100-00000000000a') then
    raise exception 'FAIL: A bekommt eine Mitteilung über die eigene Eintragung';
  end if;
end $$;

-- B sieht beide Einträge und A „nur, wann Zeit ist“, ohne Titel
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000b","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.group_entries where group_id = '00000000-0000-4000-e100-0000000000f1') <> 2 then
    raise exception 'FAIL: Mitglied sieht die Einträge nicht';
  end if;
  if (select count(*) from public.calendar_busy(current_date, current_date + 6) where name = 'Kal A' and title is null
        and starts = '10:00' and ends = '11:00') <> 1 then
    raise exception 'FAIL: Freigabe „Nur, wann Du Zeit hast“: %', (select json_agg(b) from public.calendar_busy(current_date, current_date + 6) b);
  end if;
end $$;
-- B sagt ab
select public.answer_group_entry((select id from t_ids where k = 'eltern'), 'no');
-- B darf eintragen, solange alle dürfen
insert into t_ids values ('b', public.save_group_entry(null, '00000000-0000-4000-e100-0000000000f1',
  jsonb_build_object('want', 'Oma zum Arzt', 'on_date', current_date + 3, 'at_time', '14:00'), null));
-- Direkt in die Tabelle schreiben geht nicht
do $$ begin
  begin
    insert into public.group_entries (group_id, want) values ('00000000-0000-4000-e100-0000000000f1', 'Vorbei');
    raise exception 'FAIL: Direktes Schreiben in group_entries';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin
  if (select count(*) from public.push_outbox where user_id = '00000000-0000-4000-e100-00000000000a' and title = 'Kal B kann nicht') <> 1 then
    raise exception 'FAIL: A erfährt die Absage nicht';
  end if;
  if (select answer from public.group_entry_people where user_id = '00000000-0000-4000-e100-00000000000b') <> 'no' then
    raise exception 'FAIL: Antwort nicht gespeichert';
  end if;
end $$;

-- Nur die Gründer:in: Dann darf B nicht mehr eintragen
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000a","role":"authenticated"}';
select public.set_group_calendar('00000000-0000-4000-e100-0000000000f1', true, 'founder');
select public.share_my_calendar('00000000-0000-4000-e100-0000000000f1', 'titles');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000b","role":"authenticated"}';
do $$ begin
  begin
    perform public.save_group_entry(null, '00000000-0000-4000-e100-0000000000f1', jsonb_build_object('want', 'Kino'), null);
    raise exception 'FAIL: B trägt ein, obwohl nur die Gründer:in darf';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  if (select title from public.calendar_busy(current_date, current_date + 6) where name = 'Kal A') <> 'Zahnarzt' then
    raise exception 'FAIL: Freigabe „Alle Termine mit Titel“ zeigt keinen Titel';
  end if;
end $$;

-- C ist kein Mitglied und sieht nichts
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000c","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.group_entries) or exists (select 1 from public.calendar_busy(current_date, current_date + 6))
     or exists (select 1 from public.calendar_shares where group_id = '00000000-0000-4000-e100-0000000000f1') then
    raise exception 'FAIL: Nicht-Mitglied sieht etwas';
  end if;
  begin
    perform public.answer_group_entry((select id from t_ids where k = 'muell'), 'yes');
    raise exception 'FAIL: Nicht-Mitglied sagt zu';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

-- Erinnerung an „Müll rausbringen“ (ohne Zuordnung): beide bekommen sie, jede Person ihre eigene. Der Server läuft
-- ohne angemeldete Person.
reset role;
set local request.jwt.claims = '{}';
delete from public.push_outbox where user_id in ('00000000-0000-4000-e100-00000000000a', '00000000-0000-4000-e100-00000000000b');
update public.group_entries set created_at = now() - interval '2 days' where group_id = '00000000-0000-4000-e100-0000000000f1';
do $$
declare
  v_fire timestamptz := ((now() at time zone 'Europe/Berlin')::date + time '17:30') at time zone 'Europe/Berlin';
begin
  perform public.queue_due_reminders(v_fire + interval '1 minute');
  if (select count(*) from public.push_outbox where title = 'Um 18:30: Müll rausbringen' and body = 'Familie, in einer Stunde.'
        and user_id in ('00000000-0000-4000-e100-00000000000a', '00000000-0000-4000-e100-00000000000b')) <> 2 then
    raise exception 'FAIL: Nicht beide bekommen die Erinnerung: %', (select json_agg(o) from public.push_outbox o
      where user_id in ('00000000-0000-4000-e100-00000000000a', '00000000-0000-4000-e100-00000000000b'));
  end if;
  -- Ein zweiter Lauf schickt nichts doppelt
  perform public.queue_due_reminders(v_fire + interval '2 minutes');
  if (select count(*) from public.push_outbox where title = 'Um 18:30: Müll rausbringen') <> 2 then
    raise exception 'FAIL: Erinnerung doppelt';
  end if;
  -- Tagesplan zählt den gemeinsamen Eintrag mit
  if (select body from public.reminder_day_plan('00000000-0000-4000-e100-00000000000b', 'Europe/Berlin', current_date))
       not like '%Müll rausbringen um 18:30 (Familie)%' then
    raise exception 'FAIL: Tagesplan ohne gemeinsamen Eintrag';
  end if;
end $$;

-- „Elternabend“: B hat abgesagt, bekommt also keine Erinnerung, A schon (alle, wenn niemand zugeordnet ist, gilt
-- hier nicht, weil B zugeordnet ist)
do $$ begin
  if exists (select 1 from public.group_entries_open_on('00000000-0000-4000-e100-00000000000b', 'Europe/Berlin', current_date + 2) e
              where e.want = 'Elternabend') then
    raise exception 'FAIL: Erinnerung trotz „Kann nicht“';
  end if;
end $$;

-- Erledigt für alle
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000b","role":"authenticated"}';
select public.set_group_entry_done((select id from t_ids where k = 'muell'), current_date, true);
reset role;
do $$ begin
  if exists (select 1 from public.group_entries_open_on('00000000-0000-4000-e100-00000000000a', 'Europe/Berlin', current_date) e
              where e.want = 'Müll rausbringen') then
    raise exception 'FAIL: Erledigt gilt nicht für alle';
  end if;
end $$;

-- B tritt aus: Zuordnung weg, nichts mehr zu sehen
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000b","role":"authenticated"}';
select public.leave_group('00000000-0000-4000-e100-0000000000f1');
do $$ begin
  if exists (select 1 from public.group_entries) or exists (select 1 from public.calendar_busy(current_date, current_date + 6)) then
    raise exception 'FAIL: Früheres Mitglied sieht noch etwas';
  end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.group_entry_people where user_id = '00000000-0000-4000-e100-00000000000b') then
    raise exception 'FAIL: Zuordnung bleibt nach dem Austritt';
  end if;
  -- Der Eintrag von B bleibt in der Gruppe
  if not exists (select 1 from public.group_entries where want = 'Oma zum Arzt') then
    raise exception 'FAIL: Eintrag eines früheren Mitglieds ist weg';
  end if;
end $$;

-- Ausgeschaltet: Mitglieder sehen nichts mehr, die Einträge bleiben für später
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e100-00000000000a","role":"authenticated"}';
select public.set_group_calendar('00000000-0000-4000-e100-0000000000f1', false);
do $$ begin
  if exists (select 1 from public.group_entries) then raise exception 'FAIL: Ausgeschalteter Kalender sichtbar'; end if;
end $$;

rollback;
