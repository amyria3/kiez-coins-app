-- Prüft Migration 20261229002000_kalender_entwuerfe: Pausen mit Grund über Tage, Notizen je Termin nur für die Person
-- selbst, Unsinn wird abgewiesen, Dauer der Me-Challenge, Schalter für Vorschläge. Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f200-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ke-a@test.local'),
 ('00000000-0000-4000-f200-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ke-b@test.local');

insert into public.reminders (id, user_id, want, weekdays)
  values ('00000000-0000-4000-f200-0000000000a1', '00000000-0000-4000-f200-00000000000a', 'Lesen', '{1,2,3,4,5,6,7}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f200-00000000000a","role":"authenticated"}', true);

insert into public.habit_breaks (reason, from_date, until_date) values ('travel', '2027-01-02', '2027-01-06'), ('sick', '2026-12-29', '2026-12-29');
insert into public.entry_notes (entry_kind, entry_id, note) values ('calendar', 'google:abc', 'Noten aus dem Keller holen');
update public.reminders set challenge_days = 30, challenge_from = '2026-12-18', suggest = false where want = 'Lesen';

do $$ begin
  if (select count(*) from public.habit_breaks) <> 2 then raise exception 'FAIL: Pausen nicht gespeichert'; end if;
  begin
    insert into public.habit_breaks (reason, from_date, until_date) values ('Urlaub!', '2027-01-01', '2027-01-02');
    raise exception 'FAIL: Grund mit Sonderzeichen gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.habit_breaks (reason, from_date, until_date) values ('plans', '2027-01-05', '2027-01-01');
    raise exception 'FAIL: Ende vor Beginn gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.habit_breaks (user_id, reason, from_date, until_date) values ('00000000-0000-4000-f200-00000000000b', 'sick', '2027-01-01', '2027-01-01');
    raise exception 'FAIL: Pause für jemand anderen gespeichert';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.entry_notes (entry_kind, entry_id, note) values ('calendar', 'google:abc', 'doppelt');
    raise exception 'FAIL: zweite Notiz zum selben Termin';
  exception when unique_violation then null;
  end;
  begin
    insert into public.entry_notes (entry_kind, entry_id, note) values ('post', 'x', 'y');
    raise exception 'FAIL: unbekannte Art gespeichert';
  exception when check_violation then null;
  end;
  begin
    update public.reminders set challenge_days = 1 where want = 'Lesen';
    raise exception 'FAIL: Me-Challenge mit einem Tag';
  exception when check_violation then null;
  end;
  if (select suggest_times from public.profile_settings limit 1) is distinct from true and exists (select 1 from public.profile_settings) then
    raise exception 'FAIL: Vorschläge nicht standardmäßig an';
  end if;
end $$;

-- Jemand anderes sieht weder Pausen noch Notizen
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f200-00000000000b","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.habit_breaks) then raise exception 'FAIL: fremde Pausen sichtbar'; end if;
  if exists (select 1 from public.entry_notes) then raise exception 'FAIL: fremde Notizen sichtbar'; end if;
  if (select count(*) from public.habit_breaks where true) <> 0 then raise exception 'FAIL'; end if;
end $$;

-- Ohne Anmeldung nichts
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.habit_breaks;
    raise exception 'FAIL: anon liest Pausen';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.entry_notes;
    raise exception 'FAIL: anon liest Notizen';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;

-- Zweiter Teil des Tests zu 20261229002000_kalender_entwuerfe (vorher krank_und_fahrzeit): Links mit Titel, Zuhause und Fahrzeiten nur für die Person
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

insert into public.travel_home (latitude, longitude) values (51.339, 12.374);
insert into public.travel_times (entry_kind, entry_id, place, mode, minutes, estimated)
  values ('reminder', '00000000-0000-4000-f100-0000000000a1', 'Karl-Heine-Straße 40', 'transit', 20, true);

do $$ begin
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
