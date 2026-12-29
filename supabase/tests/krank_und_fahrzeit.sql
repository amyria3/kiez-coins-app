-- Prüft Migration 20261229001000_krank_und_fahrzeit: Grund beim Aussetzen, Links mit Titel, Zuhause und Fahrzeiten nur für die Person
-- selbst, Unsinn wird abgewiesen, alte Schreibweise ohne Grund geht weiter. Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f100-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','kf-a@test.local'),
 ('00000000-0000-4000-f100-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','kf-b@test.local');

insert into public.reminders (id, user_id, want, weekdays)
  values ('00000000-0000-4000-f100-0000000000a1', '00000000-0000-4000-f100-00000000000a', 'Klavier', '{1,2,3,4,5,6,7}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f100-00000000000a","role":"authenticated"}', true);

-- Alte App ohne Grund: Pausentag
insert into public.reminder_skipped (reminder_id, day) values ('00000000-0000-4000-f100-0000000000a1', '2026-12-28');
insert into public.reminder_skipped (reminder_id, day, reason) values ('00000000-0000-4000-f100-0000000000a1', '2026-12-29', 'sick');
insert into public.travel_home (latitude, longitude) values (51.339, 12.374);
insert into public.travel_times (entry_kind, entry_id, place, mode, minutes, estimated)
  values ('reminder', '00000000-0000-4000-f100-0000000000a1', 'Karl-Heine-Straße 40', 'transit', 20, true);

do $$ begin
  if (select reason from public.reminder_skipped where day = '2026-12-28') <> 'pause' then
    raise exception 'FAIL: ohne Grund ist es kein Pausentag';
  end if;
  begin
    insert into public.reminder_skipped (reminder_id, day, reason) values ('00000000-0000-4000-f100-0000000000a1', '2026-12-27', 'urlaub');
    raise exception 'FAIL: unbekannter Grund gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_times (entry_kind, entry_id, mode, minutes) values ('group', 'x', 'rakete', 5);
    raise exception 'FAIL: unbekanntes Verkehrsmittel gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_times (entry_kind, entry_id, mode, minutes) values ('group', 'y', 'bike', 0);
    raise exception 'FAIL: null Minuten gespeichert';
  exception when check_violation then null;
  end;
  update public.reminders set links = '[{"url":"https://open.spotify.com/x","title":"Laufen mit 160 BPM"}]' where want = 'Klavier';
  begin
    update public.reminders set links = '{"url":"x"}' where want = 'Klavier';
    raise exception 'FAIL: Links ohne Liste gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_home (user_id, latitude, longitude) values ('00000000-0000-4000-f100-00000000000b', 1, 1);
    raise exception 'FAIL: Zuhause für jemand anderen gespeichert';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Jemand anderes sieht weder Grund noch Zuhause noch Fahrzeit
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f100-00000000000b","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.reminder_skipped) then raise exception 'FAIL: fremde Aussetzer sichtbar'; end if;
  if exists (select 1 from public.travel_home) then raise exception 'FAIL: fremdes Zuhause sichtbar'; end if;
  if exists (select 1 from public.travel_times) then raise exception 'FAIL: fremde Fahrzeit sichtbar'; end if;
  update public.travel_times set minutes = 1;
  delete from public.travel_home;
end $$;

-- Ohne Anmeldung gar kein Zugriff
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.travel_times;
    raise exception 'FAIL: Gast liest Fahrzeiten';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Die Angaben der Person sind unverändert
reset role;
do $$ begin
  if (select minutes from public.travel_times where entry_id = '00000000-0000-4000-f100-0000000000a1') <> 20 then
    raise exception 'FAIL: fremde Änderung an der Fahrzeit';
  end if;
  if not exists (select 1 from public.travel_home where user_id = '00000000-0000-4000-f100-00000000000a') then
    raise exception 'FAIL: fremdes Löschen des Zuhauses';
  end if;
end $$;

rollback;
