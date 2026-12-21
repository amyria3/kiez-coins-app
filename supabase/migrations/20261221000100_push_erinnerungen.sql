-- Push-Mitteilungen für Erinnerungen und Termine (Maria, 21.12.2026: „Haben unsere Termine und unsere To-dos
-- Erinnerungen auch Push-Erinnerungen?“ – bisher nicht. Ihr Ziel: „wie können wir dafür sorgen, dass diese App auch als
-- Organizer besser funktioniert?“).
--
-- Weg: derselbe wie alle anderen Mitteilungen (queue_push → push_outbox → Edge Function `push` → Web-Push bzw. Expo).
-- Ein Auftrag alle 5 Minuten reiht ein, was fällig ist. Keine Wecker auf dem Gerät: Die Web-App kann keine planen, und
-- jede Änderung müsste auf allen Geräten neu geplant werden. Weil nur der Server verschickt, kommt jede Mitteilung
-- genau einmal (Tabelle reminder_pushes).
--
-- Was kommt (Ortszeit der Person, `profile_settings.time_zone`, die App trägt sie beim Start ein):
-- * Tagesplan um 8:00, nur wenn etwas ansteht: Termine und Fristen des Tages, feste Wochentage, „x-mal pro Woche“,
--   wenn es knapp wird oder der Lieblingstag ist (gleiche Grenze wie der Kater, isRelaxed in reminderDates.ts),
--   gemerkte Schaufenster-Termine und Termine aus eingebundenen Kalendern
-- * Mit Uhrzeit („um 9:00“, „von 9:00 bis 11:00“): ab Werk 1 Stunde vorher (Maria, 21.12.2026)
-- * Mit Frist und Uhrzeit („bis 18:00“): ab Werk 3 Stunden vorher (Maria, 21.12.2026)
--   Je Erinnerung wählbar (`reminders.remind_before` in Minuten: 15, 60, 180, 1440; 0 = keine; leer = ab Werk), Maria
--   am 21.12.2026 auf der Karte „Je Termin wählbar“
-- * Gemerkte Termine aus Schaufenstern und Termine mit Uhrzeit aus eingebundenen Kalendern: 1 Stunde vorher
-- Nichts, was erledigt, ausgesetzt, aufgegeben oder gelöscht ist, und nichts, was erst nach dem Zeitpunkt angelegt
-- wurde. Nachts kommt nur etwas, wenn die Person selbst eine Uhrzeit in der Nacht eingetragen hat.
--
-- Schalter: `push_reminders` (Dein Konto › Benachrichtigungen › „Erinnerungen und Termine“), ab Werk an. Je
-- eingebundenem Kalender `routine_calendars.notify` (Funktionen › Kalender, ab Werk an: Maria, 21.12.2026, „vielleicht
-- wollen die ja nur meine nutzen“). Wer Routine unter Funktionen ausgeblendet hat, bekommt keine.
-- Termine eingebundener Kalender holt die Edge Function `kalender` stündlich in routine_calendar_events (Aktion `sync`).
-- Voraussetzung: 20261220000200_push_kommentare, 20261220000100_funktionen_am_konto, 20261113000100_kalender_schalter.
-- Läuft auch mehrfach ohne Fehler.

-- 1. Schalter, Zeitzone und Vorlauf je Erinnerung
alter table public.reminders
  add column if not exists remind_before smallint check (remind_before is null or remind_before between 0 and 1440);

alter table public.profile_settings
  add column if not exists push_reminders boolean not null default true,
  add column if not exists time_zone text check (time_zone is null or char_length(time_zone) <= 64);

-- Nur Zeitzonen, die Postgres kennt; alles andere wird leer (dann gilt Europe/Berlin)
create or replace function public.profile_settings_time_zone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.time_zone is not null and not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    new.time_zone := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.profile_settings_time_zone() from public, anon, authenticated;
drop trigger if exists profile_settings_time_zone on public.profile_settings;
create trigger profile_settings_time_zone before insert or update of time_zone on public.profile_settings
  for each row execute function public.profile_settings_time_zone();

-- 2. Neue Art in der Warteschlange
alter table public.push_outbox drop constraint if exists push_outbox_category_check;
alter table public.push_outbox add constraint push_outbox_category_check
  check (category in ('messages', 'challenges', 'friends', 'showcase', 'mentions', 'comments', 'reminders'));

-- 3. queue_push kennt die neue Art (sonst unverändert gegenüber 20261220000200)
create or replace function public.queue_push(p_user uuid, p_category text, p_title text, p_body text, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_actor uuid := auth.uid();
begin
  if p_user is null or p_user = v_actor then return; end if;
  if v_actor is not null and public.is_blocked_between(p_user, v_actor) then return; end if;
  if not exists (
    select 1 from public.profile_settings s
     where s.user_id = p_user and s.push
       and case p_category
             when 'messages' then s.push_messages
             when 'challenges' then s.push_challenges
             when 'friends' then s.push_friends
             when 'showcase' then s.push_showcase
             when 'mentions' then s.push_mentions
             when 'comments' then s.push_comments
             when 'reminders' then s.push_reminders
             else false
           end
  ) then return; end if;
  if not exists (select 1 from public.push_subscriptions d where d.user_id = p_user) then return; end if;
  insert into public.push_outbox (user_id, category, title, body, url)
  values (p_user, p_category, left(p_title, 120), left(coalesce(p_body, ''), 300), coalesce(p_url, '/'))
  returning id into v_id;
  -- Asynchron: Die Edge Function holt die Zeile selbst. Ohne Schlüssel, denn sie verschickt nur, was schon hier steht.
  perform net.http_post(
    url := 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/push',
    body := jsonb_build_object('id', v_id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
exception when others then
  -- Push darf nie das eigentliche Ereignis (Nachricht, Annehmen …) verhindern
  raise warning 'push: %', sqlerrm;
end;
$$;
revoke execute on function public.queue_push(uuid, text, text, text, text) from public, anon, authenticated;

-- 4. Was schon verschickt ist: je Erinnerung bzw. Termin und Zeitpunkt einmal. Wird die Uhrzeit geändert, ist es ein
-- neuer Zeitpunkt und es kommt eine neue Mitteilung.
create table if not exists public.reminder_pushes (
  item_id uuid not null,
  fire_at timestamptz not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, fire_at)
);
alter table public.reminder_pushes enable row level security;
revoke all on public.reminder_pushes from anon, authenticated;


-- 5. Eingebundene Kalender: Schalter je Kalender und die Termine der nächsten Tage, die der Server kennt
alter table public.routine_calendars add column if not exists notify boolean not null default true;

create table if not exists public.routine_calendar_events (
  calendar_id uuid not null references public.routine_calendars (id) on delete cascade,
  -- UID und Beginn aus dem Kalender (wie die id in der App)
  event_key text not null check (char_length(event_key) <= 600),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) <= 300),
  starts_at timestamptz,
  -- Ganztägig: nur der Tag
  day date,
  updated_at timestamptz not null default now(),
  primary key (calendar_id, event_key),
  check ((starts_at is null) <> (day is null))
);
create index if not exists routine_calendar_events_user_idx on public.routine_calendar_events (user_id);
alter table public.routine_calendar_events enable row level security;
revoke all on public.routine_calendar_events from anon, authenticated;

-- Wann die Edge Function zuletzt abgeglichen hat; sie macht es höchstens alle 20 Minuten, wer immer sie aufruft
create table if not exists public.routine_calendar_syncs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now()
);
alter table public.routine_calendar_syncs enable row level security;
revoke all on public.routine_calendar_syncs from anon, authenticated;

-- Wer Mitteilungen bekommen kann: Hauptschalter, Schalter „Erinnerungen und Termine“, Routine nicht ausgeblendet und
-- mindestens ein angemeldetes Gerät
create or replace function public.reminder_push_people()
returns table (user_id uuid, tz text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, coalesce(s.time_zone, 'Europe/Berlin')
    from public.profile_settings s
   where s.push and s.push_reminders
     and coalesce((s.funktionen ->> 'routineHidden')::boolean, false) = false
     and exists (select 1 from public.push_subscriptions d where d.user_id = s.user_id);
$$;
revoke execute on function public.reminder_push_people() from public, anon, authenticated;
grant execute on function public.reminder_push_people() to service_role;

-- 6. Erinnerungen, die an einem Tag anstehen und noch offen sind (feste Tage und einmalige mit Datum)
create or replace function public.reminders_open_on(p_user uuid, p_tz text, p_day date)
returns setof public.reminders
language sql
stable
security definer
set search_path = ''
as $$
  select r.* from public.reminders r
   where r.user_id = p_user and r.archived_at is null and r.ended_as is null
     and (r.on_date = p_day or (r.on_date is null and r.weekdays @> array[extract(isodow from p_day)::smallint]))
     and not exists (select 1 from public.reminder_skipped k where k.reminder_id = r.id and k.day = p_day)
     and not exists (
       select 1 from public.reminder_done x
        where x.reminder_id = r.id
          -- einmalig: einmal erledigt reicht; feste Tage: an diesem Tag erledigt
          and (r.on_date is not null or (x.done_at at time zone p_tz)::date = p_day)
     );
$$;
revoke execute on function public.reminders_open_on(uuid, text, date) from public, anon, authenticated;

-- Großer Anfang: „joggen gehen“ → „Joggen gehen“
create or replace function public.capitalized(p text)
returns text language sql immutable set search_path = '' as $$ select upper(left(p, 1)) || substr(p, 2) $$;
revoke execute on function public.capitalized(text) from public, anon, authenticated;

-- 7. Einzelne Mitteilungen, die gerade fällig sind: Zeitpunkt in den letzten 15 Minuten (der Auftrag läuft alle
-- 5 Minuten; so geht bei einer Verspätung nichts verloren, und nichts kommt Stunden zu spät)
create or replace function public.reminder_pushes_due(p_user uuid, p_tz text, p_now timestamptz default now())
returns table (item_id uuid, fire_at timestamptz, title text, body text, url text)
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    -- Heute und morgen: Bis zu einem Tag Vorlauf landet am Vortag
    select ((p_now at time zone p_tz)::date + n) as d from generate_series(0, 1) n
  ),
  timed as (
    select r.id, r.want, r.place, r.created_at, r.at_time, r.until_time, d.d,
      case when r.at_time is not null then 'start' else 'deadline' end as kind,
      coalesce(r.remind_before, case when r.at_time is not null then 60 else 180 end) as lead,
      case
        when r.at_time is not null then (d.d + r.at_time) at time zone p_tz
        else (d.d + r.until_time) at time zone p_tz
      end - make_interval(mins => coalesce(r.remind_before, case when r.at_time is not null then 60 else 180 end)) as fire
    from days d
    cross join lateral public.reminders_open_on(p_user, p_tz, d.d) r
    where (r.at_time is not null or (r.until_time is not null and r.until_time <> time '23:59'))
      and r.remind_before is distinct from 0
  )
  select t.id, t.fire,
    -- Bei einem Tag Vorlauf: „Morgen um 9:00: …“
    public.capitalized(
      case when t.d > (p_now at time zone p_tz)::date then 'Morgen ' else '' end
      || case t.kind
        when 'start' then 'um ' || to_char(t.at_time, 'FMHH24:MI') || ': '
        else 'bis ' || to_char(t.until_time, 'FMHH24:MI') || ': '
      end
    ) || public.capitalized(t.want),
    case
      when t.kind = 'start' then case t.lead when 15 then 'In 15 Minuten.' when 60 then 'In einer Stunde.'
        when 180 then 'In drei Stunden.' when 1440 then 'Morgen ist es so weit.' else 'In ' || t.lead || ' Minuten.' end
      else case t.lead when 15 then 'Noch 15 Minuten Zeit.' when 60 then 'Noch eine Stunde Zeit.'
        when 180 then 'Noch drei Stunden Zeit.' when 1440 then 'Noch einen Tag Zeit.' else 'Noch ' || t.lead || ' Minuten Zeit.' end
    end
      || coalesce(' Ort: ' || nullif(btrim(t.place), '') || '.', ''),
    '/routine/' || t.id
  from timed t
  where t.fire <= p_now and t.fire > p_now - interval '15 minutes' and t.created_at < t.fire
  union all
  -- Gemerkte Termine aus Schaufenstern
  select e.id, e.starts_at - interval '1 hour',
    'Um ' || to_char(e.starts_at at time zone p_tz, 'FMHH24:MI') || ': ' || e.title,
    s.name || ', in einer Stunde.' || coalesce(' Ort: ' || nullif(btrim(e.location), '') || '.', ''),
    '/routine'
  from public.event_saves es
  join public.showcase_events e on e.id = es.event_id
  join public.showcases s on s.id = e.showcase_id
  where es.user_id = p_user and e.cancelled_at is null
    and e.starts_at - interval '1 hour' <= p_now
    and e.starts_at - interval '1 hour' > p_now - interval '15 minutes'
    and es.created_at < e.starts_at - interval '1 hour'
  union all
  -- Termine mit Uhrzeit aus eingebundenen Kalendern mit Schalter an
  select md5(ce.calendar_id::text || ce.event_key)::uuid, ce.starts_at - interval '1 hour',
    'Um ' || to_char(ce.starts_at at time zone p_tz, 'FMHH24:MI') || ': ' || ce.title,
    c.name || ', in einer Stunde.',
    '/routine'
  from public.routine_calendar_events ce
  join public.routine_calendars c on c.id = ce.calendar_id
  where ce.user_id = p_user and c.shown and c.notify and ce.starts_at is not null
    and ce.starts_at - interval '1 hour' <= p_now
    and ce.starts_at - interval '1 hour' > p_now - interval '15 minutes';
$$;
revoke execute on function public.reminder_pushes_due(uuid, text, timestamptz) from public, anon, authenticated;

-- 8. Tagesplan: was heute ansteht, nach Uhrzeit, Ganztägiges und Offenes danach. Leer, wenn nichts ansteht.
create or replace function public.reminder_day_plan(p_user uuid, p_tz text, p_day date)
returns table (items integer, body text)
language sql
stable
security definer
set search_path = ''
as $$
  with week as (select date_trunc('week', p_day)::date as monday, extract(isodow from p_day)::int as dow),
  entries as (
    -- Feste Tage und einmalige von heute
    select coalesce(r.at_time, nullif(r.until_time, time '23:59')) as t,
      public.capitalized(r.want) || case
        when r.at_time is not null then ' um ' || to_char(r.at_time, 'FMHH24:MI')
        when r.until_time is not null and r.until_time <> time '23:59' then ' bis ' || to_char(r.until_time, 'FMHH24:MI')
        else ''
      end as label
    from public.reminders_open_on(p_user, p_tz, p_day) r
    union all
    -- x-mal pro Woche, wenn es knapp wird oder heute der Lieblingstag ist
    select null, public.capitalized(q.want) || ' (noch ' || q.left_ || '× diese Woche)'
    from (
      select r.want, r.preferred_day,
        greatest(0, r.per_week
          - (select count(*) from public.reminder_skipped k where k.reminder_id = r.id and k.day between w.monday and p_day)
          - (select count(*) from public.reminder_done x where x.reminder_id = r.id
               and (x.done_at at time zone p_tz)::date between w.monday and p_day))::int as left_,
        w.dow,
        exists (select 1 from public.reminder_done x where x.reminder_id = r.id and (x.done_at at time zone p_tz)::date = p_day)
          or exists (select 1 from public.reminder_skipped k where k.reminder_id = r.id and k.day = p_day) as today_settled
      from public.reminders r, week w
      where r.user_id = p_user and r.archived_at is null and r.ended_as is null
        and r.per_week is not null and r.on_date is null and r.weekdays is null
    ) q
    where q.left_ > 0 and not q.today_settled
      and ((q.preferred_day is not null and q.dow >= q.preferred_day) or 8 - q.dow - q.left_ < 2)
    union all
    -- Gemerkte Schaufenster-Termine
    select (e.starts_at at time zone p_tz)::time, e.title || ' um ' || to_char(e.starts_at at time zone p_tz, 'FMHH24:MI')
    from public.event_saves es join public.showcase_events e on e.id = es.event_id
    where es.user_id = p_user and e.cancelled_at is null and (e.starts_at at time zone p_tz)::date = p_day
    union all
    -- Eingebundene Kalender mit Schalter an
    select (ce.starts_at at time zone p_tz)::time,
      ce.title || coalesce(' um ' || to_char(ce.starts_at at time zone p_tz, 'FMHH24:MI'), '')
    from public.routine_calendar_events ce join public.routine_calendars c on c.id = ce.calendar_id
    where ce.user_id = p_user and c.shown and c.notify
      and coalesce((ce.starts_at at time zone p_tz)::date, ce.day) = p_day
  )
  select count(*)::int, string_agg(label, ', ' order by t nulls last, label)
  from entries
  having count(*) > 0;
$$;
revoke execute on function public.reminder_day_plan(uuid, text, date) from public, anon, authenticated;

-- 9. Alle 5 Minuten: für jede Person einreihen, was fällig ist, und zwischen 8:00 und 8:15 den Tagesplan
create or replace function public.queue_due_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  u record;
  it record;
  v_local timestamp;
  v_plan_at timestamptz;
  v_plan record;
  v_count integer := 0;
begin
  for u in select * from public.reminder_push_people() loop
    for it in select * from public.reminder_pushes_due(u.user_id, u.tz, p_now) loop
      insert into public.reminder_pushes (item_id, fire_at, user_id) values (it.item_id, it.fire_at, u.user_id)
      on conflict do nothing;
      if found then
        perform public.queue_push(u.user_id, 'reminders', it.title, it.body, it.url);
        v_count := v_count + 1;
      end if;
    end loop;
    v_local := p_now at time zone u.tz;
    v_plan_at := (v_local::date + time '08:00') at time zone u.tz;
    if p_now >= v_plan_at and p_now < v_plan_at + interval '15 minutes' then
      select * into v_plan from public.reminder_day_plan(u.user_id, u.tz, v_local::date);
      if v_plan.items is not null then
        -- Kennung des Tagesplans: die Person selbst, je Tag ein Zeitpunkt
        insert into public.reminder_pushes (item_id, fire_at, user_id) values (u.user_id, v_plan_at, u.user_id)
        on conflict do nothing;
        if found then
          perform public.queue_push(u.user_id, 'reminders', 'Heute in Deiner Routine', v_plan.body, '/routine');
          v_count := v_count + 1;
        end if;
      end if;
    end if;
  end loop;
  delete from public.reminder_pushes where created_at < now() - interval '30 days';
  return v_count;
end;
$$;
revoke execute on function public.queue_due_reminders(timestamptz) from public, anon, authenticated;

-- cron.schedule ersetzt einen Auftrag mit demselben Namen
select cron.schedule('erinnerungen-push', '*/5 * * * *', 'select public.queue_due_reminders()');
-- Eingebundene Kalender stündlich abgleichen, 10 Minuten vor dem Tagesplan um 8:00 (die Edge Function holt die Adressen)
select cron.schedule('kalender-abgleich', '50 * * * *', $$select net.http_post(
  url := 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/kalender',
  body := '{"action":"sync"}'::jsonb,
  headers := '{"Content-Type": "application/json"}'::jsonb
)$$);
