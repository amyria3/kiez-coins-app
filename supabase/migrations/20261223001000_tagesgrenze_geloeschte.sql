-- Tagesgrenze für Posts zählt gelöschte getrennt (Maria Arkadieff, 2026-12-23: „Können wir das anheben auf 10
-- nicht-gelöschte Posts und genauso viele Fehlversuche?“). Ersetzt die Zählung aus Migration 20261222000400.
-- Pro Kalendertag (Berliner Zeit) höchstens 10 Posts, die noch stehen (auch Entwürfe), und dazu 10 Fehlversuche, also
-- Posts, die wieder gelöscht wurden (Papierkorb, status deleted). Zusammen höchstens 20 neue Posts am Tag; wer mehr
-- löscht, hat entsprechend weniger übrig. Löschen selbst sperrt nie. Alles andere wie vorher: Text in Teilen zählt einmal, Service-Schlüssel ausgenommen.
-- Läuft mehrfach ohne Fehler.

create or replace function public.challenges_tagesgrenze()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_start timestamptz := date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin';
  v_kept int;
  v_deleted int;
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  select count(*) filter (where status is distinct from 'deleted'),
         count(*) filter (where status = 'deleted')
    into v_kept, v_deleted
  from public.challenges
  where author_id = new.author_id
    and created_at >= v_start
    and coalesce(series_part, 1) = 1;
  if v_kept >= 10 then
    raise exception 'Du hast heute schon 10 Posts angelegt. Morgen geht es weiter.'
      using errcode = 'P0001', hint = 'daily_limit';
  end if;
  if v_kept + v_deleted >= 20 then
    raise exception 'Du hast heute schon 20 Posts angelegt, gelöschte zählen mit. Morgen geht es weiter.'
      using errcode = 'P0001', hint = 'daily_limit_deleted';
  end if;
  return new;
end;
$$;

revoke all on function public.challenges_tagesgrenze() from public, anon, authenticated;
