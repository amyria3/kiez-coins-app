-- Gemeinsame Einträge im Abo-Link des Kalenders (2026-12-30, Doku app/TODO.md „Kalender: gemeinsame Einträge im
-- Abo-Link“). Die Edge Function kalender schrieb bisher nur `reminders` ins Abo. Diese Funktion liefert ihr die
-- gemeinsamen Einträge, die die Person im Kalender sieht: Gruppe mit Kalender an, Mitglied, Schalter „anzeigen“ nicht
-- aus, an sie gerichtet oder an niemanden (und nicht abgelehnt), nicht von einer blockierten Person. Dieselben Regeln
-- wie `group_entries_open_on`, nur ohne Tag: Das Abo zeigt die Termine, der Kalender der Person ordnet sie ein.
-- Rein ergänzend: eine neue Funktion, nur für den Service (die Function), nicht für Konten.
create or replace function public.routine_feed_group_entries(p_user uuid)
returns setof public.group_entries
language sql stable security definer set search_path to '' as $$
  select e.* from public.group_entries e
  join public.groups g on g.id = e.group_id and g.calendar_on
  join public.group_members m on m.group_id = e.group_id and m.user_id = p_user
  where (e.on_date is not null or e.weekdays is not null)
    and coalesce((select pr.shown from public.group_calendar_prefs pr where pr.group_id = e.group_id and pr.user_id = p_user), true)
    and case when exists (select 1 from public.group_entry_people x where x.entry_id = e.id)
      then exists (select 1 from public.group_entry_people x where x.entry_id = e.id and x.user_id = p_user and x.answer <> 'no')
      else true end
    and public.group_entry_seen(e, p_user);
$$;

revoke execute on function public.routine_feed_group_entries(uuid) from public, anon, authenticated;
