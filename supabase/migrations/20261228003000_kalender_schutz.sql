-- Schutz für gemeinsame Kalender (Prüfung 2026-12-28, Maria Arkadieff: „prüfe, ob Code stimmt und ob Sicherheitslücken
-- bestehen“; Regel „Unbegrenzte Aufrufe sind immer ein Risiko“, kiez-coins/cra/notaus-und-rollen.md Teil 3).
--
-- 1. Mitteilungen von Mitglied zu Mitglied: Dieselbe Mitteilung geht höchstens einmal in der Stunde an dieselbe Person,
--    alle zusammen höchstens 20 am Tag. Vorher schickte jedes An- und Abwählen bei „Wer ist dabei?“ (live gespeichert)
--    und jedes Hin und Her zwischen „Bin dabei“ und „Kann nicht“ eine neue Mitteilung.
-- 2. Neue Einträge: höchstens 60 in der Stunde je Konto.
-- 3. „Nur ansehen“: Wer blockiert ist oder blockiert hat, sieht den Kalender der anderen Person nicht.
-- 4. Die zwei Rechte-Prüfungen brauchen keine Rolle ohne Anmeldung.

create or replace function public.group_push(p_user uuid, p_group uuid, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_actor uuid := auth.uid();
  v_same boolean;
  v_day boolean;
begin
  if v_actor is not null then
    -- Beide zählen, damit auch abgewiesene Versuche die Tagesgrenze füllen
    v_same := private.aufruf_zaehlen('kalender_push:' || v_actor || ':' || p_user || ':' || md5(coalesce(p_title, '') || coalesce(p_url, '')), 1, 3600);
    v_day := private.aufruf_zaehlen('kalender_push:' || v_actor || ':' || p_user, 20, 86400);
    if not (v_same and v_day) then return; end if;
  end if;
  if coalesce((select pr.notify and pr.shown from public.group_calendar_prefs pr where pr.group_id = p_group and pr.user_id = p_user), true) then
    perform public.queue_push(p_user, 'reminders', p_title, p_body, p_url);
  end if;
end;
$$;
revoke execute on function public.group_push(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function private.group_entry_grenze()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is not null and not private.aufruf_zaehlen('kalender_eintrag:' || auth.uid(), 60, 3600) then
    perform public.group_error('Gerade sind sehr viele neue Einträge entstanden. Du kannst in einer Stunde wieder etwas eintragen.', 'rate_limit');
  end if;
  return new;
end;
$$;
revoke all on function private.group_entry_grenze() from public, anon, authenticated;
drop trigger if exists group_entries_grenze on public.group_entries;
create trigger group_entries_grenze before insert on public.group_entries
  for each row execute function private.group_entry_grenze();

create or replace function public.calendar_busy(p_from date, p_to date)
returns table (group_id uuid, user_id uuid, name text, day date, starts time, ends time, title text)
language sql stable security definer set search_path to '' as $$
  with shares as (
    select distinct on (s.user_id) s.group_id, s.user_id, s.level
      from public.calendar_shares s
      join public.groups g on g.id = s.group_id and g.calendar_on
      join public.group_members me on me.group_id = s.group_id and me.user_id = (select auth.uid())
     where s.user_id <> (select auth.uid()) and (p_to - p_from) between 0 and 62
       and not public.is_blocked_between(s.user_id, (select auth.uid()))
     -- Wer mehreren gemeinsamen Gruppen freigibt, erscheint einmal, mit der offeneren Stufe
     order by s.user_id, (s.level = 'titles') desc
  ),
  days as (select d::date as d from generate_series(p_from, p_to, interval '1 day') d)
  select s.group_id, s.user_id, p.handle, d.d, r.at_time,
    coalesce(r.until_time, least(r.at_time + interval '1 hour', time '23:59')),
    case when s.level = 'titles' then public.capitalized(r.want) end
  from shares s
  join public.profiles p on p.id = s.user_id
  join public.reminders r on r.user_id = s.user_id and r.archived_at is null and r.ended_as is null and r.at_time is not null
  join days d on r.on_date = d.d or (r.on_date is null and r.weekdays @> array[extract(isodow from d.d)::smallint])
  order by d.d, r.at_time;
$$;
revoke execute on function public.calendar_busy(date, date) from public, anon;
grant execute on function public.calendar_busy(date, date) to authenticated;

revoke execute on function public.in_group_calendar(uuid) from public, anon;
revoke execute on function public.can_edit_group_calendar(uuid) from public, anon;
grant execute on function public.in_group_calendar(uuid), public.can_edit_group_calendar(uuid) to authenticated;
