-- Mitteilungen zu Terminen (Maria Arkadieff, 2026-12-28):
-- 1. Termine aus eingebundenen Kalendern nennen den Kalender mit „Aus …“ (zu „Josefs Family, in einer Stunde.“: „Aus
--    Josefs Family“).
-- 2. Sie zeigen den Ort („Es muss natürlich die Location zeigen“). Die Edge Function `kalender` liest dafür LOCATION
--    und schreibt sie in die neue Spalte `routine_calendar_events.location`. Erst diese Migration, dann `kalender`.
-- 3. Tippen führt zum Termin („Beim Klick auf die Benachrichtigung landete ich in der App. Nicht beim Termin“): Der
--    Link nennt Tag und Karte (`/routine?tag=…&karte=…`, src/app/routine/index.tsx), bei einem Ort dazu `ort=…` für den
--    Knopf „In Google Maps öffnen“ (src/data/pushTarget.ts).

alter table public.routine_calendar_events add column if not exists location text;

-- Wert für einen Link-Parameter (RFC 3986): alles außer A–Z, a–z, 0–9 und - . _ ~ als %XX der UTF-8-Bytes
CREATE OR REPLACE FUNCTION public.url_encoded(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$
  select coalesce(string_agg(
    case when x between 48 and 57 or x between 65 and 90 or x between 97 and 122 or x in (45, 46, 95, 126) then chr(x)
      else '%' || upper(lpad(to_hex(x), 2, '0')) end, '' order by i), '')
  from (select i, get_byte(convert_to(p, 'UTF8'), i) as x from generate_series(0, octet_length(convert_to(p, 'UTF8')) - 1) i) b
$function$;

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
    '/routine/' || t.id || coalesce('?ort=' || public.url_encoded(nullif(btrim(t.place), '')), '')
  from timed t
  where t.fire <= p_now and t.fire > p_now - interval '15 minutes' and t.created_at < t.fire
  union all
  -- Gemerkte Termine aus Schaufenstern
  select e.id, e.starts_at - interval '1 hour',
    'Um ' || to_char(e.starts_at at time zone p_tz, 'FMHH24:MI') || ': ' || e.title,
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
  -- (Maria, 2026-12-28: „Aus Josefs Family“); Übersetzung in supabase/functions/push/texte.ts
  select md5(ce.calendar_id::text || ce.event_key)::uuid, ce.starts_at - interval '1 hour',
    'Um ' || to_char(ce.starts_at at time zone p_tz, 'FMHH24:MI') || ': ' || ce.title,
    'Aus ' || c.name || ', in einer Stunde.' || coalesce(' Ort: ' || nullif(btrim(ce.location), '') || '.', ''),
    '/routine?tag=' || to_char(ce.starts_at at time zone p_tz, 'YYYY-MM-DD') || '&karte=' || public.url_encoded('e:' || ce.event_key)
      || coalesce('&ort=' || public.url_encoded(nullif(btrim(ce.location), '')), '')
  from public.routine_calendar_events ce
  join public.routine_calendars c on c.id = ce.calendar_id
  where ce.user_id = p_user and c.shown and c.notify and ce.starts_at is not null
    and ce.starts_at - interval '1 hour' <= p_now
    and ce.starts_at - interval '1 hour' > p_now - interval '15 minutes';
$function$;

revoke execute on function public.url_encoded(text) from public, anon, authenticated;
