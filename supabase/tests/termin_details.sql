-- Prüft Migration 20261228000300_termin_details (Maria Arkadieff, 2026-12-28): Termine aus eingebundenen Kalendern halten
-- alle Angaben, alte Zeilen und alte Schreibweise der Edge Function gehen weiter, und weder Gäste noch angemeldete
-- Personen lesen die Tabelle, auch nicht die eigenen Zeilen. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird
-- am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e200-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','td-a@test.local');
insert into public.routine_calendars (id, user_id, name, url) values
 ('00000000-0000-4000-e200-0000000000c1', '00000000-0000-4000-e200-00000000000a', 'Arbeit', 'https://example.org/a.ics');

-- So schreibt die alte `kalender` (ohne die neuen Spalten): geht weiter, Standardwerte greifen
insert into public.routine_calendar_events (calendar_id, event_key, user_id, title, starts_at, location) values
 ('00000000-0000-4000-e200-0000000000c1', 'alt@x:1', '00000000-0000-4000-e200-00000000000a', 'Alt', now() + interval '2 hours', 'Leipzig');
do $$ begin
  if (select attendees from public.routine_calendar_events where event_key = 'alt@x:1') <> '[]'::jsonb
     or (select details from public.routine_calendar_events where event_key = 'alt@x:1') <> '{}'::jsonb then
    raise exception 'FAIL: Standardwerte fehlen';
  end if;
end $$;

-- So schreibt die neue `kalender`
insert into public.routine_calendar_events (calendar_id, event_key, user_id, title, starts_at, ends_at, location, description,
  url, conference_url, status, organizer, attendees, categories, recurrence, details) values
 ('00000000-0000-4000-e200-0000000000c1', 'neu@x:1', '00000000-0000-4000-e200-00000000000a', 'Planung',
  now() + interval '3 hours', now() + interval '4 hours', 'Café Fleury', 'Bitte pünktlich.',
  'https://example.org/termin', 'https://meet.google.com/abc-defg-hij', 'tentative',
  '{"name":"Anna","email":"anna@example.org"}',
  '[{"name":"Anna","email":"anna@example.org","status":"accepted"},{"email":"ben@example.org","status":"pending"}]',
  '{Arbeit}', 'FREQ=WEEKLY;BYDAY=MO', '{"alarms":[10],"extra":{"X-FOO":"bar"}}');
-- Ganztägig über drei Tage
insert into public.routine_calendar_events (calendar_id, event_key, user_id, title, day, end_day) values
 ('00000000-0000-4000-e200-0000000000c1', 'urlaub@x:1', '00000000-0000-4000-e200-00000000000a', 'Urlaub', current_date + 1, current_date + 4);

-- Unsinn lehnt die Tabelle ab
do $$ begin
  insert into public.routine_calendar_events (calendar_id, event_key, user_id, title, starts_at, status)
  values ('00000000-0000-4000-e200-0000000000c1', 'x:1', '00000000-0000-4000-e200-00000000000a', 'X', now(), 'cancelled');
  raise exception 'FAIL: Abgesagter Termin gespeichert';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.routine_calendar_events (calendar_id, event_key, user_id, title, starts_at, attendees)
  values ('00000000-0000-4000-e200-0000000000c1', 'x:2', '00000000-0000-4000-e200-00000000000a', 'X', now(), '{"a":1}');
  raise exception 'FAIL: Teilnehmende ohne Liste gespeichert';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.routine_calendar_events (calendar_id, event_key, user_id, title, day, ends_at)
  values ('00000000-0000-4000-e200-0000000000c1', 'x:3', '00000000-0000-4000-e200-00000000000a', 'X', current_date, now());
  raise exception 'FAIL: Ganztägiger Termin mit Endzeit gespeichert';
exception when check_violation then null;
end $$;

-- Tagesplan und Mitteilungen lesen die Tabelle weiter (Funktion aus 20261228000100 / 20261228000200)
do $$ begin
  perform * from public.reminder_pushes_due('00000000-0000-4000-e200-00000000000a', 'Europe/Berlin', now());
end $$;

-- Niemand außer dem Server liest Beschreibung und Teilnehmende, auch die Person selbst nicht direkt
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000a","role":"authenticated"}';
do $$ begin
  perform description, attendees from public.routine_calendar_events;
  raise exception 'FAIL: Angemeldete lesen routine_calendar_events';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.routine_calendar_events set description = 'x';
  raise exception 'FAIL: Angemeldete ändern routine_calendar_events';
exception when insufficient_privilege then null;
end $$;
reset role;
set local role anon;
do $$ begin
  perform attendees from public.routine_calendar_events;
  raise exception 'FAIL: Gäste lesen routine_calendar_events';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
