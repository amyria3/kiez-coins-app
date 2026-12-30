-- Deine Orte (Maria Arkadieff, 2026-12-30, Karte „Sollen eigene Orte Tage und Uhrzeiten bekommen?“: „Orte mit Tagen und
-- Uhrzeit“). Neben dem Zuhause (`travel_home`, bleibt unverändert für alte App-Fassungen) trägt die Person weitere
-- Orte ein, zum Beispiel „Arbeit“ Mo–Fr 9–17 Uhr. Der Kalender rechnet die Wegzeit vom Ort, an dem sie vor einem
-- Termin ist. Gespeichert wird je Ort nur ein auf rund 100 m gerundeter Punkt (drei Nachkommastellen), keine Adresse,
-- und nur die Person selbst liest ihre Orte. Rein ergänzend: neue Tabelle, keine vorhandenen Daten berührt.
-- Test: supabase/tests/deine_orte.sql.

create table if not exists public.travel_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  latitude numeric(6, 3) not null check (latitude between -90 and 90),
  longitude numeric(6, 3) not null check (longitude between -180 and 180),
  -- Wochentage 1 = Montag bis 7 = Sonntag; leer heißt: ohne feste Zeit, nur von Hand im Termin wählbar
  weekdays smallint[] check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ '{1,2,3,4,5,6,7}')),
  -- Von und bis gehören zusammen; bis vor von heißt über Mitternacht (Nachtschicht)
  from_time time,
  until_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint travel_places_times check ((from_time is null) = (until_time is null) and (from_time is null or from_time <> until_time))
);
create index if not exists travel_places_user_idx on public.travel_places (user_id);
comment on table public.travel_places is
  'Orte für die Wegzeit (Deine Orte im Kalender): Name, gerundeter Punkt, Tage und Uhrzeiten. Nur für die Person selbst.';

alter table public.travel_places enable row level security;
drop policy if exists "Eigene Orte" on public.travel_places;
create policy "Eigene Orte" on public.travel_places for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.travel_places from anon;

-- Höchstens 10 Orte je Person: Mehr braucht niemand für die Wegzeit, und die Liste bleibt überschaubar
create or replace function public.travel_places_grenze()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select count(*) from public.travel_places where user_id = new.user_id) >= 10 then
    raise exception 'Höchstens 10 Orte' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists travel_places_grenze on public.travel_places;
create trigger travel_places_grenze before insert on public.travel_places
  for each row execute function public.travel_places_grenze();
