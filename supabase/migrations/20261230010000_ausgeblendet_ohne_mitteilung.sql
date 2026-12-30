-- Ausgeblendete Termine und auf morgen Geschobenes ohne Mitteilung (2026-12-30, Doku app/TODO.md „Erinnerungen per
-- Push: Lücken“). Seit Migration 20261229000200 stehen ausgeblendete Termine (`routine_hidden_events`) und auf morgen
-- geschobene „x-mal pro Woche“-Aufgaben (`reminder_postponed`) im Konto, die Mitteilungen lasen sie aber nicht:
-- Ein ausgeblendeter Termin aus einem eingebundenen Kalender meldete sich trotzdem eine Stunde vorher und stand in der
-- Morgenübersicht, eine geschobene Aufgabe stand dort als „noch 2× diese Woche“.
-- Rein ergänzend: zwei Funktionen mit gleicher Signatur ersetzt, je ein Filter mehr, Wortlaut unverändert. `event_id`
-- ist dieselbe id wie `event_key` (Function kalender, `rowOf`). Die Function push braucht kein neues Ausrollen.

CREATE OR REPLACE FUNCTION public.reminder_pushes_due(p_user uuid, p_tz text, p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(item_id uuid, fire_at timestamp with time zone, title text, body text, url text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with days as (
    -- Heute und morgen: Bis zu einem Tag Vorlauf landet am Vortag
    select ((p_now at time zone p_tz)::date + n) as d from generate_series(0, 1) n
  ),
  base as (
    select r.id, r.want, r.place, r.created_at, r.at_time, r.until_time, d.d,
      case when r.at_time is not null then 'start' else 'deadline' end as kind,
      coalesce(r.remind_before, case when r.at_time is not null then 60 else 180 end) as lead,
      tt.mode, tt.minutes, tt.estimated,
      -- Fahrzeit + 20 Minuten, nur vor Terminen mit Uhrzeit
      case when r.at_time is not null and tt.minutes is not null then tt.minutes + 20 end as travel_lead,
      (d.d + coalesce(r.at_time, r.until_time)) at time zone p_tz as at_
    from days d
    cross join lateral public.reminders_open_on(p_user, p_tz, d.d) r
    left join public.travel_times tt on tt.user_id = p_user and tt.entry_kind = 'reminder' and tt.entry_id = r.id::text
    where (r.at_time is not null or (r.until_time is not null and r.until_time <> time '23:59'))
      and r.remind_before is distinct from 0
  ),
  timed as (
    select b.*, b.at_ - make_interval(mins => greatest(b.lead, coalesce(b.travel_lead, 0))) as fire from base b
  )
  select t.id, t.fire,
    -- Blatt G: „Chorprobe um 16:00“, bei einem Tag Vorlauf „Morgen: Chorprobe um 16:00“; Fristen wie bisher
    case t.kind
      when 'start' then case when t.d > (p_now at time zone p_tz)::date then 'Morgen: ' else '' end
        || public.capitalized(t.want) || ' um ' || to_char(t.at_time, 'FMHH24:MI')
      else public.capitalized(case when t.d > (p_now at time zone p_tz)::date then 'Morgen ' else '' end
        || 'bis ' || to_char(t.until_time, 'FMHH24:MI') || ': ') || public.capitalized(t.want)
    end,
    public.push_start_text(t.kind, t.lead, t.travel_lead, t.mode, t.minutes, t.estimated, t.place),
    '/routine/' || t.id || coalesce('?ort=' || public.url_encoded(nullif(btrim(t.place), '')), '')
  from timed t
  where t.fire <= p_now and t.fire > p_now - interval '15 minutes' and t.created_at < t.fire
  union all
  -- Gemerkte Termine aus Schaufenstern
  select e.id, e.starts_at - interval '1 hour',
    e.title || ' um ' || to_char(e.starts_at at time zone p_tz, 'FMHH24:MI'),
    s.name || ', in einer Stunde.' || public.push_place_text(e.location),
    '/routine?tag=' || to_char(e.starts_at at time zone p_tz, 'YYYY-MM-DD') || '&karte=' || public.url_encoded('s:' || e.id)
      || coalesce('&ort=' || public.url_encoded(nullif(btrim(e.location), '')), '')
  from public.event_saves es
  join public.showcase_events e on e.id = es.event_id
  join public.showcases s on s.id = e.showcase_id
  where es.user_id = p_user and e.cancelled_at is null
    and e.starts_at - interval '1 hour' <= p_now
    and e.starts_at - interval '1 hour' > p_now - interval '15 minutes'
    and es.created_at < e.starts_at - interval '1 hour'
  union all
  -- Termine mit Uhrzeit aus eingebundenen Kalendern mit Schalter an. „Aus …“ nennt, woher der Termin kommt
  -- (Maria, 2026-12-28: „Aus Josefs Family“). Mit Fahrzeit (Blatt G, Chorprobe aus Google): Fahrzeit + 20 Minuten
  -- vorher, wenn das früher ist als eine Stunde.
  select c2.key, c2.fire,
    c2.title || ' um ' || to_char(c2.starts_at at time zone p_tz, 'FMHH24:MI'),
    case when c2.travel_lead is not null
      then public.push_start_text('start', 60, c2.travel_lead, c2.mode, c2.minutes, c2.estimated, c2.location)
      else 'Aus ' || c2.cname || ', in einer Stunde.' || public.push_place_text(c2.location)
    end,
    '/routine?tag=' || to_char(c2.starts_at at time zone p_tz, 'YYYY-MM-DD') || '&karte=' || public.url_encoded('e:' || c2.event_key)
      || coalesce('&ort=' || public.url_encoded(nullif(btrim(c2.location), '')), '')
  from (
    select md5(ce.calendar_id::text || ce.event_key)::uuid as key, ce.title, ce.starts_at, ce.location, ce.event_key,
      c.name as cname, tt.mode, tt.minutes, tt.estimated, tt.minutes + 20 as travel_lead,
      ce.starts_at - make_interval(mins => greatest(60, coalesce(tt.minutes + 20, 0))) as fire
    from public.routine_calendar_events ce
    join public.routine_calendars c on c.id = ce.calendar_id
    left join public.travel_times tt on tt.user_id = p_user and tt.entry_kind = 'calendar' and tt.entry_id = ce.event_key
    where ce.user_id = p_user and c.shown and c.notify and ce.starts_at is not null
      and not exists (select 1 from public.routine_hidden_events h where h.user_id = p_user and h.event_id = ce.event_key)
  ) c2
  where c2.fire <= p_now and c2.fire > p_now - interval '15 minutes';
$function$;

create or replace function public.reminder_day_overview(p_user uuid, p_tz text, p_day date)
returns table (items integer, title text, body text)
language sql stable security definer set search_path to '' as $$
  with week as (select date_trunc('week', p_day)::date as monday, extract(isodow from p_day)::int as dow),
  entries as (
    -- Feste Tage und einmalige von heute
    select r.at_time as at_, nullif(r.until_time, time '23:59') as until_,
      public.capitalized(r.want) || case
        when r.at_time is null and r.until_time is not null and r.until_time <> time '23:59' then ' bis ' || to_char(r.until_time, 'FMHH24:MI')
        else ''
      end as label
    from public.reminders_open_on(p_user, p_tz, p_day) r
    union all
    -- x-mal pro Woche, wenn es knapp wird oder heute der Lieblingstag ist
    select null, null, public.capitalized(q.want) || ' (noch ' || q.left_ || '× diese Woche)'
    from (
      select r.want, r.preferred_day,
        greatest(0, r.per_week
          - (select count(*) from public.reminder_skipped k where k.reminder_id = r.id and k.day between w.monday and p_day)
          - (select count(*) from public.reminder_done x where x.reminder_id = r.id
               and (x.done_at at time zone p_tz)::date between w.monday and p_day))::int as left_,
        w.dow,
        exists (select 1 from public.reminder_done x where x.reminder_id = r.id and (x.done_at at time zone p_tz)::date = p_day)
          or exists (select 1 from public.reminder_skipped k where k.reminder_id = r.id and k.day = p_day)
          -- Auf morgen geschoben (Migration 20261229000200): heute nicht mehr vorhaben
          or exists (select 1 from public.reminder_postponed z where z.reminder_id = r.id and z.day = p_day) as today_settled
      from public.reminders r, week w
      where r.user_id = p_user and r.archived_at is null and r.ended_as is null
        and r.per_week is not null and r.on_date is null and r.weekdays is null
    ) q
    where q.left_ > 0 and not q.today_settled
      and ((q.preferred_day is not null and q.dow >= q.preferred_day) or 8 - q.dow - q.left_ < 2)
    union all
    -- Gemerkte Schaufenster-Termine
    select (e.starts_at at time zone p_tz)::time, null, e.title
    from public.event_saves es join public.showcase_events e on e.id = es.event_id
    where es.user_id = p_user and e.cancelled_at is null and (e.starts_at at time zone p_tz)::date = p_day
    union all
    -- Eingebundene Kalender mit Schalter an; ganztägige ohne Uhrzeit
    select (ce.starts_at at time zone p_tz)::time, null, ce.title
    from public.routine_calendar_events ce join public.routine_calendars c on c.id = ce.calendar_id
    where ce.user_id = p_user and c.shown and c.notify
      and coalesce((ce.starts_at at time zone p_tz)::date, ce.day) = p_day
      and not exists (select 1 from public.routine_hidden_events h where h.user_id = p_user and h.event_id = ce.event_key)
    union all
    -- Gemeinsame Kalender, nur mit eigenem Schalter
    select ge.at_time, nullif(ge.until_time, time '23:59'),
      public.capitalized(ge.want) || case
        when ge.at_time is null and ge.until_time is not null and ge.until_time <> time '23:59' then ' bis ' || to_char(ge.until_time, 'FMHH24:MI')
        else ''
      end
    from public.group_entries_open_on(p_user, p_tz, p_day) ge
    where coalesce((select s.push_shared_calendars from public.profile_settings s where s.user_id = p_user), true)
  ),
  summary as (
    select count(*)::int as items,
      count(*) filter (where at_ is not null)::int as termine,
      min(at_) as first_at,
      string_agg(label, ', ' order by until_ nulls last, label) filter (where at_ is null) as plans
    from entries
  )
  select s.items,
    case s.termine when 0 then 'Du hast heute keine Termine' when 1 then 'Du hast heute einen Termin'
      else 'Du hast heute ' || s.termine || ' Termine' end,
    case
      when s.termine = 1 then 'Dein einziger Termin heute ist um ' || to_char(s.first_at, 'FMHH24:MI') || '.'
      when s.termine > 1 and s.first_at < time '10:00' then 'Dein erster Termin ist schon um ' || to_char(s.first_at, 'FMHH24:MI') || ' (oh je!).'
      when s.termine > 1 then 'Dein erster Termin ist um ' || to_char(s.first_at, 'FMHH24:MI') || '.'
      else ''
    end
    || case
      when s.plans is null then ''
      when s.termine > 0 then ' Und Du hast vor: ' || s.plans || '.'
      else 'Du hast vor: ' || s.plans || '.'
    end
  from summary s
  where s.items > 0;
$$;

revoke execute on function public.reminder_pushes_due(uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.reminder_day_overview(uuid, text, date) from public, anon, authenticated;
