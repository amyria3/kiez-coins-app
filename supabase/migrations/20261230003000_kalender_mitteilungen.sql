-- Mitteilungen des Kalenders nach Blatt G (Maria Arkadieff, 2026-12-28, „Passt“), aus der Prüfung aller Chats
-- (2026-12-30). Rein ergänzend: eine neue Spalte mit Standard, neue Hilfsfunktionen, vorhandene Funktionen mit gleicher
-- Signatur ersetzt. Test: supabase/tests/kalender_mitteilungen.sql.
--
-- 1. Erinnerung zur Zeit Fahrzeit + 20 Minuten (Maria, 2026-12-28: „die Zeit der … Push-Benachrichtigung davor sollte
--    sich daraus errechnen. Plus 20 Minuten.“). Hat ein Termin mit Uhrzeit eine Fahrzeit (`travel_times`, eigene
--    Termine, gemeinsame Kalender, verbundene Kalender), kommt die Mitteilung Fahrzeit + 20 Minuten vor Beginn. Ist
--    „Erinnerung vorher?“ früher, gilt die frühere Zeit (Koordinator, 2026-12-28). „Erinnerung vorher? Keine“ bleibt aus.
-- 2. Wortlaut nach Blatt G: „Chorprobe um 16:00 / Dein nächster Termin … Mit dem Fahrrad brauchst Du 12 Minuten.“,
--    „Aus Familie: Jonas abholen“, morgens „Du hast heute 5 Termine / Dein erster Termin ist schon um 9:30 (oh je!).
--    Und Du hast vor: …“ (Maria, 2026-12-28, 00:50: „Dein erster Termin ist schon um 7 Uhr morgens (oh je!)“,
--    „dein einziger Termin heute“). Geschätzte Zeiten mit „ca.“ wie in der App. Übersetzt beim Versand von
--    supabase/functions/push/texte.ts.
-- 3. Eigener Schalter für Mitteilungen der gemeinsamen Kalender (Maria, 2026-12-28: „Bauen wir das fertig“; der Plan
--    sah ihn vor): `push_shared_calendars`, ab Werk an, ein Unter-Schalter von „Erinnerungen und Termine“, denn die
--    Mitteilungen laufen weiter über die Art `reminders`. Daneben bleibt der Schalter je Kalender
--    (`group_calendar_prefs.notify`).

alter table public.profile_settings add column if not exists push_shared_calendars boolean not null default true;
comment on column public.profile_settings.push_shared_calendars is
  'Mitteilungen aus gemeinsamen Kalendern (eingetragen, geändert, vor dem Termin). Wirkt nur mit push_reminders.';

-- Satz zur Anreise: „Mit dem Fahrrad brauchst Du 12 Minuten.“, geschätzt „ca. 12 Minuten“
create or replace function public.push_travel_text(p_mode text, p_minutes integer, p_estimated boolean)
returns text language sql immutable set search_path to '' as $$
  select case p_mode
      when 'bike' then 'Mit dem Fahrrad brauchst Du '
      when 'transit' then 'Mit den Öffentlichen brauchst Du '
      when 'car' then 'Mit dem Auto brauchst Du '
      else 'Zu Fuß brauchst Du '
    end || case when p_estimated then 'ca. ' else '' end || p_minutes || ' Minuten.';
$$;

-- Vorlauf als Satz, wie bisher in reminder_pushes_due
create or replace function public.push_lead_text(p_kind text, p_lead integer)
returns text language sql immutable set search_path to '' as $$
  select case
    when p_kind = 'start' then case p_lead when 15 then 'In 15 Minuten.' when 60 then 'In einer Stunde.'
      when 180 then 'In drei Stunden.' when 1440 then 'Morgen ist es so weit.' else 'In ' || p_lead || ' Minuten.' end
    else case p_lead when 15 then 'Noch 15 Minuten Zeit.' when 60 then 'Noch eine Stunde Zeit.'
      when 180 then 'Noch drei Stunden Zeit.' when 1440 then 'Noch einen Tag Zeit.' else 'Noch ' || p_lead || ' Minuten Zeit.' end
  end;
$$;

-- Text vor einem Termin: Gibt die Anreise den Ausschlag, „Dein nächster Termin.“, sonst der Vorlauf; dann die Anreise,
-- dann der Ort. Ohne Fahrzeit wie bisher („In einer Stunde. Ort: Praxis.“).
create or replace function public.push_start_text(p_kind text, p_lead integer, p_travel_lead integer, p_mode text,
  p_minutes integer, p_estimated boolean, p_place text)
returns text language sql immutable set search_path to '' as $$
  select case
      when p_travel_lead is not null and p_travel_lead >= p_lead then 'Dein nächster Termin.'
      else public.push_lead_text(p_kind, p_lead)
    end
    || case when p_travel_lead is not null then ' ' || public.push_travel_text(p_mode, p_minutes, p_estimated) else '' end
    || coalesce(' Ort: ' || nullif(btrim(p_place), '') || '.', '');
$$;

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
    s.name || ', in einer Stunde.' || coalesce(' Ort: ' || nullif(btrim(e.location), '') || '.', ''),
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
      else 'Aus ' || c2.cname || ', in einer Stunde.' || coalesce(' Ort: ' || nullif(btrim(c2.location), '') || '.', '')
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
  ) c2
  where c2.fire <= p_now and c2.fire > p_now - interval '15 minutes';
$function$;

-- Gemeinsame Kalender: „Aus Familie: Jonas abholen“ (Blatt G), Vorlauf wie eigene Termine, Fahrzeit der Person
-- (`travel_times` mit Art `group`). Nur mit eigenem Schalter `push_shared_calendars`.
create or replace function public.group_entry_pushes_due(p_user uuid, p_tz text, p_now timestamptz default now())
returns table (item_id uuid, fire_at timestamptz, title text, body text, url text)
language sql stable security definer set search_path to '' as $$
  with days as (select ((p_now at time zone p_tz)::date + n) as d from generate_series(0, 1) n),
  base as (
    select e.id, e.want, e.place, e.created_at, e.at_time, e.until_time, d.d, g.name as gname,
      case when e.at_time is not null then 'start' else 'deadline' end as kind,
      coalesce(e.remind_before, case when e.at_time is not null then 60 else 180 end) as lead,
      tt.mode, tt.minutes, tt.estimated,
      case when e.at_time is not null and tt.minutes is not null then tt.minutes + 20 end as travel_lead,
      (d.d + coalesce(e.at_time, e.until_time)) at time zone p_tz as at_
    from days d
    cross join lateral public.group_entries_open_on(p_user, p_tz, d.d) e
    join public.groups g on g.id = e.group_id
    left join public.travel_times tt on tt.user_id = p_user and tt.entry_kind = 'group' and tt.entry_id = e.id::text
    where (e.at_time is not null or (e.until_time is not null and e.until_time <> time '23:59'))
      and e.remind_before is distinct from 0
      and coalesce((select s.push_shared_calendars from public.profile_settings s where s.user_id = p_user), true)
  ),
  timed as (
    select b.*, b.at_ - make_interval(mins => greatest(b.lead, coalesce(b.travel_lead, 0))) as fire from base b
  )
  select t.id, t.fire,
    'Aus ' || t.gname || ': ' || public.capitalized(t.want),
    public.push_start_text(t.kind, t.lead, t.travel_lead, t.mode, t.minutes, t.estimated, t.place),
    '/routine?tag=' || to_char(t.d, 'YYYY-MM-DD') || '&karte=' || public.url_encoded('g:' || t.id)
      || coalesce('&ort=' || public.url_encoded(nullif(btrim(t.place), '')), '')
  from timed t
  where t.fire <= p_now and t.fire > p_now - interval '15 minutes' and t.created_at < t.fire;
$$;

-- Eingetragen, geändert, abgesagt: auch hier der eigene Schalter, neben dem Schalter je Kalender
create or replace function public.group_push(p_user uuid, p_group uuid, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if coalesce((select pr.notify and pr.shown from public.group_calendar_prefs pr where pr.group_id = p_group and pr.user_id = p_user), true)
     and coalesce((select s.push_shared_calendars from public.profile_settings s where s.user_id = p_user), true) then
    perform public.queue_push(p_user, 'reminders', p_title, p_body, p_url);
  end if;
end;
$$;

-- Morgenübersicht nach Blatt G. Termine sind Einträge mit Uhrzeit („um“), alles andere hat die Person vor (Fristen,
-- x-mal pro Woche, ohne Uhrzeit, ganztägig). Titel „Du hast heute 5 Termine“, Text „Dein erster Termin ist schon um
-- 9:30 (oh je!). Und Du hast vor: Yoga, Klavier üben (noch 2× diese Woche), Steuer bis 18:00.“ „schon … (oh je!)“ vor
-- 10 Uhr. `reminder_day_plan` bleibt für ältere Aufrufer, wie es ist.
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
          or exists (select 1 from public.reminder_skipped k where k.reminder_id = r.id and k.day = p_day) as today_settled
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

CREATE OR REPLACE FUNCTION public.queue_due_reminders(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u record;
  it record;
  v_local timestamp;
  v_plan_at timestamptz;
  v_plan record;
  v_count integer := 0;
begin
  for u in select * from public.reminder_push_people() loop
    -- Eigene Erinnerungen und gemeinsame Kalender; der Schlüssel enthält die Person, damit jede ihre bekommt
    for it in select * from public.reminder_pushes_due(u.user_id, u.tz, p_now)
              union all select * from public.group_entry_pushes_due(u.user_id, u.tz, p_now) loop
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
      -- Morgenübersicht nach Blatt G
      select * into v_plan from public.reminder_day_overview(u.user_id, u.tz, v_local::date);
      if v_plan.items is not null then
        -- Kennung des Tagesplans: die Person selbst, je Tag ein Zeitpunkt
        insert into public.reminder_pushes (item_id, fire_at, user_id) values (u.user_id, v_plan_at, u.user_id)
        on conflict do nothing;
        if found then
          perform public.queue_push(u.user_id, 'reminders', v_plan.title, v_plan.body, '/routine');
          v_count := v_count + 1;
        end if;
      end if;
    end if;
  end loop;
  delete from public.reminder_pushes where created_at < now() - interval '30 days';
  return v_count;
end;
$function$;

-- Nur der Server ruft die Mitteilungs-Funktionen auf
revoke execute on function public.push_travel_text(text, integer, boolean) from public, anon, authenticated;
revoke execute on function public.push_lead_text(text, integer) from public, anon, authenticated;
revoke execute on function public.push_start_text(text, integer, integer, text, integer, boolean, text) from public, anon, authenticated;
revoke execute on function public.reminder_day_overview(uuid, text, date) from public, anon, authenticated;
revoke execute on function public.reminder_pushes_due(uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.group_entry_pushes_due(uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.group_push(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.queue_due_reminders(timestamptz) from public, anon, authenticated;
