-- Prüft „Auf morgen“ und ausgeblendete Termine in der Datenbank (Migration 20261229000200, 2026-12-28): Jede Person
-- sieht und ändert nur ihre eigenen Zeilen, fremde Erinnerungen lassen sich nicht schieben, anon sieht nichts.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e400-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ga@test.local'),
 ('00000000-0000-4000-e400-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','gb@test.local');
insert into public.reminders (id, user_id, want, per_week) values
 ('00000000-0000-4000-e400-0000000000a1', '00000000-0000-4000-e400-00000000000a', 'joggen', 3),
 ('00000000-0000-4000-e400-0000000000b1', '00000000-0000-4000-e400-00000000000b', 'lesen', 2);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e400-00000000000a","role":"authenticated"}';
insert into public.reminder_postponed (reminder_id, day) values ('00000000-0000-4000-e400-0000000000a1', current_date);
insert into public.routine_hidden_events (event_id, day) values ('google:abc', current_date + 1);

do $$ begin
  begin
    insert into public.reminder_postponed (reminder_id, day) values ('00000000-0000-4000-e400-0000000000b1', current_date);
    raise exception 'FAIL: A schiebt die Erinnerung von B';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.routine_hidden_events (user_id, event_id, day) values ('00000000-0000-4000-e400-00000000000b', 'x', current_date);
    raise exception 'FAIL: A blendet für B aus';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.reminder_postponed) <> 1 or (select count(*) from public.routine_hidden_events) <> 1 then
    raise exception 'FAIL: A sieht die eigenen Zeilen nicht';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-e400-00000000000b","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.reminder_postponed) or exists (select 1 from public.routine_hidden_events) then
    raise exception 'FAIL: B sieht Zeilen von A';
  end if;
  delete from public.routine_hidden_events;
  delete from public.reminder_postponed;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-e400-00000000000a","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.reminder_postponed) <> 1 or (select count(*) from public.routine_hidden_events) <> 1 then
    raise exception 'FAIL: B hat Zeilen von A gelöscht';
  end if;
end $$;

reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.routine_hidden_events;
    raise exception 'FAIL: anon liest ausgeblendete Termine';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Erinnerung gelöscht: ihr „Auf morgen“ geht mit
delete from public.reminders where id = '00000000-0000-4000-e400-0000000000a1';
do $$ begin
  if exists (select 1 from public.reminder_postponed where reminder_id = '00000000-0000-4000-e400-0000000000a1') then
    raise exception 'FAIL: Auf morgen bleibt nach dem Löschen';
  end if;
end $$;

rollback;
