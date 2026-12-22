-- Weitere fehlende Auslöser für Push-Nachrichten (Maria, 22.12.2026, Thread „Fehlende Benachrichtigungen nachrüsten“).
--
-- Befund nach 20261222000200_push_luecken: Diese Anlässe lösen bisher keine Mitteilung aus, obwohl die App sie
-- verspricht („Du bekommst eine Nachricht, sobald {name} bestätigt hat“) oder die Person sonst nichts davon erfährt:
-- * Erledigung abgelehnt („{firstName} hat nicht als erledigt bestätigt: …“) → an alle, die die Challenge machen
-- * Challenge mit Coins bestätigt: Sie springt auf `payment_open`, nicht auf `confirmed`, darum kam kein „Bestätigt“
--   → je Person aus `challenge_payouts`
-- * We-Challenge ohne Coins bestätigt → an alle Ausgewählten, nicht nur an die erste Person (`assignee_id`)
-- * Anteil als bezahlt markiert → je Person, sobald ihr Anteil markiert ist; bisher nur an die erste Person und erst,
--   wenn alle Anteile markiert waren
-- * Anfrage an ein Schaufenster „Auf Anfrage“ → an die Gründer:in; angenommen → an die Person, die angefragt hat
-- * Gemerkter Termin verschoben → an alle, die ihn sich gemerkt haben (wie die Absage)
-- Alles über bestehende Arten und Schalter (`challenges`, `showcase`), kein neuer Schalter.
--
-- Voraussetzung: 20261222000200_push_luecken. Läuft auch mehrfach ohne Fehler.

-- 1. Wer eine Challenge macht: Ausgewählte (`joined`) einer We-Challenge, sonst die Person, die angenommen hat
create or replace function public.push_doers(p_challenge public.challenges)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id from public.challenge_participants p
   where p.challenge_id = p_challenge.id and p.status = 'joined'
  union
  select p_challenge.assignee_id where p_challenge.assignee_id is not null;
$$;
revoke execute on function public.push_doers(public.challenges) from public, anon, authenticated;

-- 2. Status der Challenge (ersetzt 20261116000300): Ablehnen neu, Bestätigt an alle, „Als bezahlt markiert“
--    wandert an die Anteile (Abschnitt 3)
create or replace function public.push_on_challenge()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_url text := '/challenge/' || new.id;
  v_user uuid;
begin
  if new.status = old.status and new.assignee_id is not distinct from old.assignee_id then return new; end if;
  if new.assignee_id is not null and old.assignee_id is null and new.status = 'accepted' then
    perform public.queue_push(new.author_id, 'challenges', 'Challenge angenommen',
      public.push_name(new.assignee_id) || ' hat ' || public.push_title(new) || ' angenommen.', v_url);
  elsif new.status = 'reported' and old.status <> 'reported' then
    perform public.queue_push(new.author_id, 'challenges', 'Erledigt gemeldet',
      public.push_name(coalesce(new.assignee_id, auth.uid())) || ' hat ' || public.push_title(new) || ' erledigt. Schau es Dir an.', v_url);
  elsif new.status = 'accepted' and old.status = 'reported' and new.rejection_reason is not null then
    for v_user in select public.push_doers(new) loop
      perform public.queue_push(v_user, 'challenges', 'Nicht bestätigt',
        public.push_name(new.author_id) || ' hat ' || public.push_title(new) || ' nicht als erledigt bestätigt: „'
          || left(new.rejection_reason, 200) || '“', v_url);
    end loop;
  elsif new.status = 'confirmed' and old.status <> 'confirmed' then
    for v_user in select public.push_doers(new) loop
      perform public.queue_push(v_user, 'challenges', 'Bestätigt', public.push_title(new) || ' ist bestätigt. Danke!', v_url);
    end loop;
  elsif new.status = 'paid' and old.status <> 'paid' then
    perform public.queue_push(new.author_id, 'challenges', 'Coins angekommen',
      'Die Coins für ' || public.push_title(new) || ' sind angekommen.', v_url);
  end if;
  return new;
exception when others then
  raise warning 'push challenge: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_challenge() from public, anon, authenticated;

-- 3. Anteile einer Challenge mit Coins: angelegt beim Bestätigen, markiert beim Bezahlen
create or replace function public.push_on_payout()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  v_url text := '/challenge/' || new.challenge_id;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if c.id is null then return new; end if;
  if tg_op = 'INSERT' then
    perform public.queue_push(new.user_id, 'challenges', 'Bestätigt',
      public.push_title(c) || ' ist bestätigt. Danke! ' || public.push_name(c.author_id) || ' zahlt Dir jetzt die Coins.', v_url);
  elsif new.paid_marked_at is not null and old.paid_marked_at is null and new.paid_at is null then
    perform public.queue_push(new.user_id, 'challenges', 'Als bezahlt markiert',
      'Die Coins für ' || public.push_title(c) || ' sind unterwegs. Sind sie angekommen?', v_url);
  end if;
  return new;
exception when others then
  raise warning 'push payout: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_payout() from public, anon, authenticated;
drop trigger if exists challenge_payouts_push on public.challenge_payouts;
create trigger challenge_payouts_push after insert or update of paid_marked_at on public.challenge_payouts
  for each row execute function public.push_on_payout();

-- 4. Schaufenster „Auf Anfrage“: Anfrage an die Gründer:in, Annahme an die Person. Wer beim Wechsel der Stufe
--    mitgenommen wird, kommt direkt als `accepted` herein und bekommt nichts.
create or replace function public.push_on_showcase_guest()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  s public.showcases;
  v_founder uuid;
begin
  select * into s from public.showcases where id = new.showcase_id;
  if s.id is null then return new; end if;
  if tg_op = 'INSERT' and new.status = 'requested' then
    select g.founder_id into v_founder from public.groups g where g.id = s.group_id;
    perform public.queue_push(v_founder, 'showcase', 'Neue Anfrage',
      public.push_name(new.user_id) || ' möchte „' || s.name || '“ folgen.', '/schaufenster/' || s.id || '/bearbeiten');
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status = 'requested' then
    perform public.queue_push(new.user_id, 'showcase', 'Anfrage angenommen',
      'Du folgst jetzt „' || s.name || '“.', '/schaufenster/' || s.id);
  end if;
  return new;
exception when others then
  raise warning 'push showcase guest: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_showcase_guest() from public, anon, authenticated;
drop trigger if exists showcase_guests_push on public.showcase_guests;
create trigger showcase_guests_push after insert or update of status on public.showcase_guests
  for each row execute function public.push_on_showcase_guest();

-- 5. Termine eines Schaufensters (ersetzt 20261222000200): neu „verschoben“ für alle, die ihn sich gemerkt haben
create or replace function public.push_on_showcase_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.showcases;
  v_url text := '/schaufenster/' || new.showcase_id;
  v_title text := coalesce(nullif(btrim(new.title), ''), 'Termin');
  v_user uuid;
begin
  select * into s from public.showcases where id = new.showcase_id;
  if s.id is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.cancelled_at is not null or new.starts_at < now() then return new; end if;
    for v_user in select f.user_id from public.showcase_follows f where f.showcase_id = s.id loop
      continue when exists (select 1 from public.group_members m where m.group_id = s.group_id and m.user_id = v_user);
      perform public.queue_push(v_user, 'showcase', 'Neuer Termin bei „' || s.name || '“',
        v_title || ', ' || public.push_event_when(v_user, new.starts_at), v_url);
    end loop;
  elsif new.cancelled_at is not null and old.cancelled_at is null and new.starts_at > now() then
    for v_user in select e.user_id from public.event_saves e where e.event_id = new.id loop
      perform public.queue_push(v_user, 'showcase', 'Termin abgesagt',
        '„' || v_title || '“ am ' || public.push_event_when(v_user, new.starts_at) || ' fällt aus.', v_url);
    end loop;
  elsif new.cancelled_at is null and new.starts_at is distinct from old.starts_at and new.starts_at > now() then
    for v_user in select e.user_id from public.event_saves e where e.event_id = new.id loop
      perform public.queue_push(v_user, 'showcase', 'Termin verschoben',
        '„' || v_title || '“ ist jetzt am ' || public.push_event_when(v_user, new.starts_at) || '.', v_url);
    end loop;
  end if;
  return new;
exception when others then
  raise warning 'push showcase event: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_showcase_event() from public, anon, authenticated;
drop trigger if exists showcase_events_push on public.showcase_events;
create trigger showcase_events_push after insert or update of cancelled_at, starts_at on public.showcase_events
  for each row execute function public.push_on_showcase_event();
