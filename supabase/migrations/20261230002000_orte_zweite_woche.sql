-- Deine Orte nur jede zweite Woche (Maria Arkadieff, 2026-12-30, 10:07 Berlin, zu „Deine Orte“: „Und noch die
-- Möglichkeit das für jede zweite Woche einzuschalten“). `week_rhythm` 1 = jede Woche (Standard, wie bisher),
-- 2 = jede zweite Woche. `week_from` ist der Montag einer Woche, in der der Ort gilt; von dort zählt der Rhythmus.
-- Rein ergänzend: zwei Spalten mit Standard bzw. leer, vorhandene Orte gelten weiter jede Woche.
-- Test: supabase/tests/orte_zweite_woche.sql.

alter table public.travel_places
  add column if not exists week_rhythm smallint not null default 1,
  add column if not exists week_from date;

do $$ begin
  alter table public.travel_places add constraint travel_places_rhythm check (
    week_rhythm in (1, 2) and (week_rhythm = 1 or (week_from is not null and extract(isodow from week_from) = 1))
  );
exception when duplicate_object then null;
end $$;

comment on column public.travel_places.week_rhythm is '1 = jede Woche, 2 = jede zweite Woche ab week_from';
comment on column public.travel_places.week_from is 'Montag einer Woche, in der der Ort gilt (nur bei jeder zweiten Woche nötig)';
