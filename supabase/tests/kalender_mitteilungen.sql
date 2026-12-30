-- Prüft Migration 20261230003000_kalender_mitteilungen: Erinnerung zur Zeit Fahrzeit + 20 Minuten, Wortlaut nach
-- Blatt G, eigener Schalter für gemeinsame Kalender, Morgenübersicht. Bricht mit „FAIL: …“ ab. Läuft in einer
-- Transaktion und wird am Ende zurückgerollt. Alle Termine liegen morgen, damit die Uhrzeit des Laufs egal ist.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f400-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','km-a@test.local'),
 ('00000000-0000-4000-f400-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','km-b@test.local');
insert into public.profile_settings (user_id, time_zone) values
 ('00000000-0000-4000-f400-00000000000a', 'Europe/Berlin'), ('00000000-0000-4000-f400-00000000000b', 'Europe/Berlin')
on conflict (user_id) do update set time_zone = 'Europe/Berlin';
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-f400-0000000000f1', 'Familie', '00000000-0000-4000-f400-00000000000a', 'KMFAMZ');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-f400-0000000000f1', '00000000-0000-4000-f400-00000000000a', 'founder'),
 ('00000000-0000-4000-f400-0000000000f1', '00000000-0000-4000-f400-00000000000b', 'member')
on conflict (group_id, user_id) do nothing;
update public.groups set calendar_on = true where id = '00000000-0000-4000-f400-0000000000f1';

-- Morgen: Chorprobe 16:00 mit Fahrrad 12 Min., Zahnarzt 12:30 mit Öffentlichen ca. 50 Min., Steuer bis 18:00
insert into public.reminders (id, user_id, want, on_date, at_time, until_time, place, created_at) values
 ('00000000-0000-4000-f400-0000000000a1', '00000000-0000-4000-f400-00000000000a', 'chorprobe', current_date + 1, '16:00', null, 'Philippuskirche', now() - interval '2 days'),
 ('00000000-0000-4000-f400-0000000000a2', '00000000-0000-4000-f400-00000000000a', 'zahnarzt', current_date + 1, '12:30', null, 'Karl-Heine-Straße 40', now() - interval '2 days'),
 ('00000000-0000-4000-f400-0000000000a3', '00000000-0000-4000-f400-00000000000a', 'steuer abgeben', current_date + 1, null, '18:00', null, now() - interval '2 days');
insert into public.travel_times (user_id, entry_kind, entry_id, place, mode, minutes, estimated) values
 ('00000000-0000-4000-f400-00000000000a', 'reminder', '00000000-0000-4000-f400-0000000000a1', 'Philippuskirche', 'bike', 12, false),
 ('00000000-0000-4000-f400-00000000000a', 'reminder', '00000000-0000-4000-f400-0000000000a2', 'Karl-Heine-Straße 40', 'transit', 50, true);
-- Gemeinsam: Jonas abholen morgen 15:00, ohne Zuordnung, betrifft beide
insert into public.group_entries (id, group_id, created_by, want, on_date, at_time, place, remind_before, created_at) values
 ('00000000-0000-4000-f400-0000000000e1', '00000000-0000-4000-f400-0000000000f1', '00000000-0000-4000-f400-00000000000a',
  'Jonas abholen', current_date + 1, '15:00', 'Sporthalle', 30, now() - interval '2 days');
-- B will keine Mitteilungen aus gemeinsamen Kalendern
update public.profile_settings set push_shared_calendars = false where user_id = '00000000-0000-4000-f400-00000000000b';

do $$
declare
  a constant uuid := '00000000-0000-4000-f400-00000000000a';
  b constant uuid := '00000000-0000-4000-f400-00000000000b';
  at_ constant timestamp := (current_date + 1)::timestamp;
  r record;
begin
  -- Chorprobe: Fahrzeit + 20 = 32 Minuten, die Stunde vorher ist früher und gilt; die Anreise steht dabei
  select * into r from public.reminder_pushes_due(a, 'Europe/Berlin', (at_ + time '15:01') at time zone 'Europe/Berlin')
    where item_id = '00000000-0000-4000-f400-0000000000a1';
  if r.title is distinct from 'Chorprobe um 16:00'
     or r.body is distinct from 'In einer Stunde. Mit dem Fahrrad brauchst Du 12 Minuten. Ort: Philippuskirche.' then
    raise exception 'FAIL: Chorprobe: % / %', r.title, r.body;
  end if;

  -- Zahnarzt: Fahrzeit + 20 = 70 Minuten, früher als die Stunde: Mitteilung um 11:20, nicht um 11:30
  select * into r from public.reminder_pushes_due(a, 'Europe/Berlin', (at_ + time '11:21') at time zone 'Europe/Berlin')
    where item_id = '00000000-0000-4000-f400-0000000000a2';
  if r.body is distinct from 'Dein nächster Termin. Mit den Öffentlichen brauchst Du ca. 50 Minuten. Ort: Karl-Heine-Straße 40.' then
    raise exception 'FAIL: Zahnarzt nicht zur Fahrzeit + 20 Minuten: %', r.body;
  end if;
  if exists (select 1 from public.reminder_pushes_due(a, 'Europe/Berlin', (at_ + time '11:31') at time zone 'Europe/Berlin')
             where item_id = '00000000-0000-4000-f400-0000000000a2' and fire_at = (at_ + time '11:30') at time zone 'Europe/Berlin') then
    raise exception 'FAIL: Zahnarzt kommt zusätzlich eine Stunde vorher';
  end if;

  -- Gemeinsam: A bekommt „Aus Familie: Jonas abholen“ 30 Minuten vorher, B mit Schalter aus nichts
  select * into r from public.group_entry_pushes_due(a, 'Europe/Berlin', (at_ + time '14:31') at time zone 'Europe/Berlin');
  if r.title is distinct from 'Aus Familie: Jonas abholen' or r.body is distinct from 'In 30 Minuten. Ort: Sporthalle.' then
    raise exception 'FAIL: Gemeinsamer Termin: % / %', r.title, r.body;
  end if;
  if exists (select 1 from public.group_entry_pushes_due(b, 'Europe/Berlin', (at_ + time '14:31') at time zone 'Europe/Berlin')) then
    raise exception 'FAIL: Schalter für gemeinsame Kalender wirkt nicht';
  end if;

  -- Morgenübersicht: zwei Termine, der erste um 12:30, dazu die Frist
  select * into r from public.reminder_day_overview(a, 'Europe/Berlin', current_date + 1);
  if r.title is distinct from 'Du hast heute 3 Termine'
     or r.body is distinct from 'Dein erster Termin ist um 12:30. Und Du hast vor: Steuer abgeben bis 18:00.' then
    raise exception 'FAIL: Morgenübersicht: % / %', r.title, r.body;
  end if;
  -- B: nur ohne gemeinsame Kalender, also nichts
  if exists (select 1 from public.reminder_day_overview(b, 'Europe/Berlin', current_date + 1)) then
    raise exception 'FAIL: Morgenübersicht von B zählt den gemeinsamen Kalender';
  end if;
  -- Früher Termin: „schon … (oh je!)“
  update public.reminders set at_time = '07:00' where id = '00000000-0000-4000-f400-0000000000a2';
  select * into r from public.reminder_day_overview(a, 'Europe/Berlin', current_date + 1);
  if r.body not like 'Dein erster Termin ist schon um 7:00 (oh je!).%' then
    raise exception 'FAIL: Früher Termin ohne „oh je“: %', r.body;
  end if;

  -- Ort mit Punkt am Ende: kein doppelter Punkt (2026-12-30)
  if public.push_place_text('Merseburger Str. ') is distinct from ' Ort: Merseburger Str.'
     or public.push_place_text('  ') <> '' or public.push_place_text(null) <> ''
     or public.push_start_text('start', 60, null, null, null, null, 'Lützner Str.') is distinct from 'In einer Stunde. Ort: Lützner Str.' then
    raise exception 'FAIL: Ort mit Punkt: %', public.push_start_text('start', 60, null, null, null, null, 'Lützner Str.');
  end if;

  -- Niemand außer dem Server ruft die Funktionen auf
  if has_function_privilege('authenticated', 'public.reminder_day_overview(uuid, text, date)', 'execute') then
    raise exception 'FAIL: Morgenübersicht für alle aufrufbar';
  end if;
end $$;

rollback;
