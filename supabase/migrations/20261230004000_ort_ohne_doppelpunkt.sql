-- Ort ohne doppelten Punkt in Mitteilungen (2026-12-30, Prüfung nach dem Ausrollen von push): Endet der Ort mit einem
-- Punkt („Merseburger Str.“), stand „Ort: Merseburger Str..“ da. Rein ergänzend: neue Hilfsfunktion, zwei Funktionen
-- mit gleicher Signatur ersetzt, Wortlaut sonst unverändert. Die Function push braucht kein neues Ausrollen, ihre
-- Regel „ Ort: (.+)\.$“ greift weiter.

-- „ Ort: X.“ ohne Punkte und Leerzeichen am Ende von X; leer, wenn kein Ort da ist
create or replace function public.push_place_text(p_place text)
returns text language sql immutable set search_path to '' as $$
  select coalesce(' Ort: ' || nullif(rtrim(btrim(p_place), '. '), '') || '.', '');
$$;

create or replace function public.push_start_text(p_kind text, p_lead integer, p_travel_lead integer, p_mode text,
  p_minutes integer, p_estimated boolean, p_place text)
returns text language sql immutable set search_path to '' as $$
  select case
      when p_travel_lead is not null and p_travel_lead >= p_lead then 'Dein nächster Termin.'
      else public.push_lead_text(p_kind, p_lead)
    end
    || case when p_travel_lead is not null then ' ' || public.push_travel_text(p_mode, p_minutes, p_estimated) else '' end
    || public.push_place_text(p_place);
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
  ) c2
  where c2.fire <= p_now and c2.fire > p_now - interval '15 minutes';
$function$;

revoke execute on function public.push_place_text(text) from public, anon, authenticated;
revoke execute on function public.push_start_text(text, integer, integer, text, integer, boolean, text) from public, anon, authenticated;
revoke execute on function public.reminder_pushes_due(uuid, text, timestamptz) from public, anon, authenticated;
