-- Prüft Migration 20261230010000_ausgeblendet_ohne_mitteilung: Ein ausgeblendeter Termin aus einem eingebundenen
-- Kalender meldet sich nicht mehr und fehlt in der Morgenübersicht; eine auf morgen geschobene „x-mal pro Woche“-Aufgabe
-- steht an diesem Tag nicht in der Übersicht. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am Ende
-- zurückgerollt. Alles liegt morgen, damit die Uhrzeit des Laufs egal ist.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f500-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ao-a@test.local');
insert into public.profile_settings (user_id, time_zone) values ('00000000-0000-4000-f500-00000000000a', 'Europe/Berlin')
on conflict (user_id) do update set time_zone = 'Europe/Berlin';
insert into public.routine_calendars (id, user_id, name, url) values
 ('00000000-0000-4000-f500-0000000000c1', '00000000-0000-4000-f500-00000000000a', 'Familie', 'https://example.test/familie.ics');
insert into public.routine_calendar_events (calendar_id, event_key, user_id, title, starts_at) values
 ('00000000-0000-4000-f500-0000000000c1', 'chor@test:1', '00000000-0000-4000-f500-00000000000a', 'Chorprobe',
  ((current_date + 1)::timestamp + time '16:00') at time zone 'Europe/Berlin'),
 ('00000000-0000-4000-f500-0000000000c1', 'zahnarzt@test:1', '00000000-0000-4000-f500-00000000000a', 'Zahnarzt',
  ((current_date + 1)::timestamp + time '16:00') at time zone 'Europe/Berlin');
-- Laufen 3× pro Woche, Lieblingstag Montag: steht ab Montag jeden Tag in der Übersicht, solange es offen ist
insert into public.reminders (id, user_id, want, per_week, preferred_day, created_at) values
 ('00000000-0000-4000-f500-0000000000a1', '00000000-0000-4000-f500-00000000000a', 'laufen', 3, 1, now() - interval '2 days');

do $$
declare
  a constant uuid := '00000000-0000-4000-f500-00000000000a';
  morgen constant date := current_date + 1;
  um constant timestamptz := ((current_date + 1)::timestamp + time '15:01') at time zone 'Europe/Berlin';
  zahnarzt constant uuid := md5('00000000-0000-4000-f500-0000000000c1' || 'zahnarzt@test:1')::uuid;
  r record;
begin
  -- Vorher: beide Termine melden sich, beide zählen, Laufen steht drin
  if (select count(*) from public.reminder_pushes_due(a, 'Europe/Berlin', um)) <> 2 then
    raise exception 'FAIL: ohne Ausblenden nicht zwei Mitteilungen';
  end if;
  select * into r from public.reminder_day_overview(a, 'Europe/Berlin', morgen);
  if r.title is distinct from 'Du hast heute 2 Termine' or r.body not like '%Laufen (noch 3× diese Woche)%' then
    raise exception 'FAIL: Übersicht vorher: % / %', r.title, r.body;
  end if;

  -- Zahnarzt ausblenden, Laufen auf morgen schieben
  insert into public.routine_hidden_events (user_id, event_id, day) values (a, 'zahnarzt@test:1', morgen);
  insert into public.reminder_postponed (reminder_id, user_id, day) values ('00000000-0000-4000-f500-0000000000a1', a, morgen);

  if exists (select 1 from public.reminder_pushes_due(a, 'Europe/Berlin', um) where item_id = zahnarzt) then
    raise exception 'FAIL: ausgeblendeter Termin meldet sich';
  end if;
  if (select count(*) from public.reminder_pushes_due(a, 'Europe/Berlin', um)) <> 1 then
    raise exception 'FAIL: Chorprobe meldet sich nicht mehr';
  end if;
  select * into r from public.reminder_day_overview(a, 'Europe/Berlin', morgen);
  if r.title is distinct from 'Du hast heute einen Termin' then
    raise exception 'FAIL: ausgeblendeter Termin zählt in der Übersicht: %', r.title;
  end if;
  if r.body like '%Laufen%' then
    raise exception 'FAIL: geschobene Aufgabe steht in der Übersicht: %', r.body;
  end if;
end;
$$;

rollback;
