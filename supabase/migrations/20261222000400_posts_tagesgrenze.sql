-- Tagesgrenze für Posts (Maria Arkadieff, 2026-12-22: „10 pro Tag“), aus der Sicherheitsprüfung der KI-Schnittstelle.
-- Eine Person legt höchstens 10 Posts pro Kalendertag (Berliner Zeit) an, in der App wie über die KI-Schnittstelle.
-- Gezählt wird jede neue Zeile in `challenges`, auch Entwürfe, Rätsel, Challenges und gelöschte Posts.
-- Ein langer Text in Teilen zählt als ein Post: Nur Zeilen ohne `series_part` oder mit Teil 1 zählen. Geprüft wird bei
-- jedem Teil, damit eine Serie gar nicht erst anfängt, wenn die Grenze erreicht ist.
-- Ausgenommen: Einfügen ohne angemeldete Person oder mit dem Service-Schlüssel (Edge Functions, Kater-Account).
-- Läuft mehrfach ohne Fehler.

create index if not exists challenges_author_created_idx on public.challenges (author_id, created_at);

create or replace function public.challenges_tagesgrenze()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_start timestamptz := date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin';
  v_count int;
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  select count(*) into v_count
  from public.challenges
  where author_id = new.author_id
    and created_at >= v_start
    and coalesce(series_part, 1) = 1;
  if v_count >= 10 then
    raise exception 'Du hast heute schon 10 Posts angelegt. Morgen geht es weiter.'
      using errcode = 'P0001', hint = 'daily_limit';
  end if;
  return new;
end;
$$;

revoke all on function public.challenges_tagesgrenze() from public, anon, authenticated;

drop trigger if exists challenges_tagesgrenze on public.challenges;
create trigger challenges_tagesgrenze
  before insert on public.challenges
  for each row execute function public.challenges_tagesgrenze();
