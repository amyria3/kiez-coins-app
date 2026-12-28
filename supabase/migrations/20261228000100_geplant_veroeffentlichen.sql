-- Posts auf einen Zeitpunkt planen (Maria Arkadieff, 27.12.2026: „Können wir das ergänzen?“, auf der Karte „Erst Server
-- und KI“). Ein Entwurf bekommt einen Zeitpunkt und die Dienste zum Weiterposten. Jede Minute veröffentlicht der
-- Zeitplaner fällige Entwürfe im Namen der Person, mit denselben Prüfungen wie in der App (publish_challenge), und
-- stößt danach das Weiterposten an. Die App zeigt geplante Posts vorerst als Entwurf; Planen geht über die
-- KI-Schnittstelle (Function `ki`, Parameter `um`).
--
-- 1. Spalten am Post: publish_at (Zeitpunkt), publish_platforms, publish_look (Rahmen/Logo), publish_error (warum es
--    nicht geklappt hat), crosspost_pending (veröffentlicht, Weiterposten steht noch aus).
-- 2. schedule_challenge: plant einen eigenen Entwurf oder nimmt die Planung zurück (p_at null).
-- 3. publish_due_challenges: nur für den Zeitplaner. Setzt je Entwurf die Anmeldung der Person (request.jwt.claims),
--    damit publish_challenge und share_challenge genau so prüfen wie in der App. Scheitert ein Entwurf, bleibt er
--    Entwurf, und der Grund steht in publish_error.
-- 4. Zeitplaner jede Minute; ruft danach die Function `weiterposten` mit action `geplant` auf. Der Aufruf trägt keine
--    Daten: Die Function postet nur, was hier als crosspost_pending markiert ist und von share_challenge freigegeben wurde.
-- Sicherheit: Die neuen Spalten setzen nur schedule_challenge und der Zeitplaner (Trigger beim Anlegen, kein UPDATE-Recht).
-- Voraussetzung: 20261226000100_schaufenster_posten_ohne_kiez.sql (publish_challenge). Läuft auch mehrfach ohne Fehler.

alter table public.challenges
  add column if not exists publish_at timestamptz,
  add column if not exists publish_platforms text[] not null default '{}',
  add column if not exists publish_look jsonb,
  add column if not exists publish_error text,
  add column if not exists crosspost_pending boolean not null default false;

-- Nur schedule_challenge und der Zeitplaner setzen diese Spalten. UPDATE ist für authenticated ohnehin nur je Spalte
-- freigegeben (diese gehören nicht dazu); INSERT ist nicht nach Spalten begrenzt, darum setzt dieser Trigger sie zurück.
-- Sonst könnte jemand einen Post gleich mit crosspost_pending anlegen und die Prüfungen von share_challenge umgehen.
create or replace function public.challenges_planen_leeren()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.publish_at := null;
  new.publish_platforms := '{}';
  new.publish_look := null;
  new.publish_error := null;
  new.crosspost_pending := false;
  return new;
end;
$$;
drop trigger if exists challenges_planen_leeren on public.challenges;
create trigger challenges_planen_leeren before insert on public.challenges
  for each row execute function public.challenges_planen_leeren();

create index if not exists challenges_publish_at on public.challenges (publish_at) where publish_at is not null and status = 'draft';
create index if not exists challenges_crosspost_pending on public.challenges (id) where crosspost_pending;

create or replace function public.schedule_challenge(
  p_challenge_id uuid,
  p_at timestamptz,
  p_platforms text[] default '{}',
  p_look jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.challenges;
  v_platforms text[] := coalesce(p_platforms, '{}');
begin
  select * into v from public.challenges
   where id = p_challenge_id and author_id = auth.uid() and status = 'draft';
  if not found then
    raise exception 'Diesen Entwurf gibt es nicht, oder er ist nicht Deiner.' using errcode = 'P0001', hint = 'not_draft';
  end if;

  if p_at is null then
    update public.challenges set publish_at = null, publish_platforms = '{}', publish_look = null, publish_error = null
     where id = p_challenge_id;
    return;
  end if;

  if p_at < now() + interval '2 minutes' or p_at > now() + interval '60 days' then
    raise exception 'Der Zeitpunkt muss zwischen 2 Minuten und 60 Tagen in der Zukunft liegen.' using errcode = 'P0001', hint = 'invalid_publish_at';
  end if;
  if v.type = 'before_after' then
    raise exception 'Me-Challenges lassen sich nicht planen.' using errcode = 'P0001', hint = 'not_schedulable';
  end if;
  -- Lange Texte verteilt die App beim Veröffentlichen auf mehrere Posts (10 Blätter je Post)
  if coalesce(cardinality(v.pages), 0) > 10 then
    raise exception 'Entwürfe mit mehr als 10 Blättern lassen sich nicht planen.' using errcode = 'P0001', hint = 'not_schedulable';
  end if;
  if exists (select 1 from unnest(v_platforms) p where p not in ('bluesky', 'mastodon', 'instagram', 'facebook', 'linkedin', 'telegram')) then
    raise exception 'Unbekannter Dienst zum Weiterposten.' using errcode = 'P0001', hint = 'invalid_platform';
  end if;
  if cardinality(v_platforms) > 0 and v.riddle_question is not null then
    raise exception 'Rätsel gehen nicht auf andere Plattformen weiter.' using errcode = 'P0001', hint = 'not_shareable';
  end if;

  update public.challenges
     set publish_at = p_at,
         publish_platforms = (select coalesce(array_agg(distinct p), '{}') from unnest(v_platforms) p),
         publish_look = p_look,
         publish_error = null
   where id = p_challenge_id;
end;
$$;
revoke execute on function public.schedule_challenge(uuid, timestamptz, text[], jsonb) from public, anon;
grant execute on function public.schedule_challenge(uuid, timestamptz, text[], jsonb) to authenticated;

create or replace function public.publish_due_challenges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_done integer := 0;
  v_exclusive boolean;
  -- Mit Schlüssel, sobald 20261228001000_aufrufgrenzen eingespielt ist (private.intern_kopf), sonst ohne
  v_headers jsonb := '{"Content-Type": "application/json"}'::jsonb;
begin
  if to_regprocedure('private.intern_kopf()') is not null then
    execute 'select private.intern_kopf()' into v_headers;
  end if;
  for v in
    select c.id, c.author_id, c.type, c.publish_platforms, c.showcase_id
      from public.challenges c
     where c.status = 'draft' and c.publish_at is not null and c.publish_at <= now()
     order by c.publish_at
     limit 50
     for update skip locked
  loop
    begin
      -- Im Namen der Person, damit auth.uid() in publish_challenge und share_challenge sie meint
      perform set_config('request.jwt.claims', json_build_object('sub', v.author_id, 'role', 'authenticated')::text, true);
      perform public.publish_challenge(
        v.id,
        now() + case when v.type = 'individual' then interval '7 days' else interval '30 days' end
      );
      -- Exklusive Schaufenster bekommen keine öffentliche Seite (wie in weiterposten: exclusiveShowcaseOf)
      select exists (select 1 from public.showcases s where s.id = v.showcase_id and s.visibility = 'invite') into v_exclusive;
      if cardinality(v.publish_platforms) > 0 and not v_exclusive then
        perform public.share_challenge(v.id);
      end if;
      update public.challenges
         set publish_at = null, publish_error = null, crosspost_pending = cardinality(v.publish_platforms) > 0
       where id = v.id;
      v_done := v_done + 1;
    exception when others then
      update public.challenges set publish_at = null, publish_error = left(sqlerrm, 300) where id = v.id;
    end;
  end loop;
  perform set_config('request.jwt.claims', '', true);

  if exists (select 1 from public.challenges where crosspost_pending) then
    perform net.http_post(
      url := 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/weiterposten',
      body := '{"action":"geplant"}'::jsonb,
      headers := v_headers
    );
  end if;
  return v_done;
end;
$$;
revoke execute on function public.publish_due_challenges() from public, anon, authenticated;

-- cron.schedule ersetzt einen Auftrag mit demselben Namen
select cron.schedule('geplant-veroeffentlichen', '* * * * *', $$select public.publish_due_challenges()$$);
