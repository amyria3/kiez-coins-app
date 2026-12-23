-- Nachtruhe für Mitteilungen, die warten können (Maria Arkadieff, 23.12.2026, Thread „Benachrichtigungs-Konzept
-- durchprüfen“: „Wichtig ist: Mitteilungen, wenn jemand schreibt und bei Terminen … Den Rest überlasse ich dir, folge
-- best practices“). Bis hierhin schwieg nur der Kater nachts; Likes, Gruppen-Posts oder Neuigkeiten kamen auch um drei
-- Uhr mit Ton.
--
-- * Zwischen 22:00 und 8:00 Ortszeit der Person (`profile_settings.time_zone`, sonst Europe/Berlin) hält `queue_push`
--   diese Arten zurück: Likes und Lob, Deine Gruppen, Schaufenster, Challenges und Rätsel, Freundschaften und
--   Einladungen, Weiterposten, Neue Funktionen.
-- * Sofort, auch nachts: Nachrichten, Kommentare und Erwähnungen (jemand schreibt Dir), Erinnerungen und Termine (die
--   Uhrzeit hat die Person selbst gesetzt; der Kater hält seine eigene Ruhe), Meldungen an die Moderation.
-- * Um 8:00 kommt das Zurückgehaltene gebündelt, so wie tagsüber: Likes je Post nur die neueste Zeile (sie nennt alle
--   bis dahin, „Ella und 3 anderen …“), Gruppen und Schaufenster je Gruppe bzw. Schaufenster nur der neueste Post, alles
--   andere einzeln. Beim Verschicken gelten die Schalter von dann, und Blockierte bekommen nichts.
-- * Die Edge Function `push` ändert sich dafür nicht: Sie bekommt wie bisher die Nummer einer Zeile in `push_outbox`.
-- * Dazu (Abschnitt 5): Neuigkeiten gelten je Konto als gesehen, auch durch Antippen der Mitteilung.
--
-- Voraussetzung: 20261223000200_neuigkeiten. Läuft auch mehrfach ohne Fehler.

-- 1. Zurückgehaltene Mitteilungen. Nur der Server kommt heran.
create table if not exists public.push_later (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Wer das Ereignis ausgelöst hat; für die Prüfung auf Blockieren beim Verschicken
  actor_id uuid references public.profiles (id) on delete cascade,
  category text not null,
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 300),
  url text not null default '/' check (url like '/%' and char_length(url) <= 300),
  send_after timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists push_later_due_idx on public.push_later (send_after);
alter table public.push_later enable row level security;
revoke all on public.push_later from anon, authenticated;

-- 2. Arten, die nachts warten
create or replace function public.push_waits_at_night(p_category text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_category in ('likes', 'groups', 'showcase', 'challenges', 'friends', 'crosspost', 'news');
$$;
revoke execute on function public.push_waits_at_night(text) from public, anon, authenticated;

-- Nächstes 8:00 Ortszeit, wenn es gerade zwischen 22:00 und 8:00 ist; sonst leer
create or replace function public.push_night_until(p_tz text, p_now timestamptz default now())
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_now at time zone p_tz;
begin
  if v_local::time >= time '22:00' then return ((v_local::date + 1) + time '08:00') at time zone p_tz; end if;
  if v_local::time < time '08:00' then return (v_local::date + time '08:00') at time zone p_tz; end if;
  return null;
end;
$$;
revoke execute on function public.push_night_until(text, timestamptz) from public, anon, authenticated;

-- 3. queue_push hält nachts zurück (sonst unverändert gegenüber 20261223000200)
create or replace function public.queue_push(p_user uuid, p_category text, p_title text, p_body text, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_actor uuid := auth.uid();
  v_tz text;
  v_until timestamptz;
begin
  if p_user is null or p_user = v_actor then return; end if;
  if v_actor is not null and public.is_blocked_between(p_user, v_actor) then return; end if;
  select coalesce(s.time_zone, 'Europe/Berlin') into v_tz from public.profile_settings s
   where s.user_id = p_user and s.push
     and case p_category
           when 'messages' then s.push_messages
           when 'challenges' then s.push_challenges
           when 'friends' then s.push_friends
           when 'showcase' then s.push_showcase
           when 'mentions' then s.push_mentions
           when 'comments' then s.push_comments
           when 'reminders' then s.push_reminders
           when 'likes' then s.push_likes
           when 'groups' then s.push_groups
           when 'moderation' then s.push_moderation
           when 'crosspost' then s.push_crosspost
           when 'news' then s.push_news
           else false
         end;
  if not found then return; end if;
  if not exists (select 1 from public.push_subscriptions d where d.user_id = p_user) then return; end if;
  if public.push_waits_at_night(p_category) then
    v_until := public.push_night_until(v_tz);
    if v_until is not null then
      insert into public.push_later (user_id, actor_id, category, title, body, url, send_after)
      values (p_user, v_actor, p_category, left(p_title, 120), left(coalesce(p_body, ''), 300), coalesce(p_url, '/'), v_until);
      return;
    end if;
  end if;
  insert into public.push_outbox (user_id, category, title, body, url)
  values (p_user, p_category, left(p_title, 120), left(coalesce(p_body, ''), 300), coalesce(p_url, '/'))
  returning id into v_id;
  -- Asynchron: Die Edge Function holt die Zeile selbst. Ohne Schlüssel, denn sie verschickt nur, was schon hier steht.
  perform net.http_post(
    url := 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/push',
    body := jsonb_build_object('id', v_id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
exception when others then
  -- Push darf nie das eigentliche Ereignis (Nachricht, Annehmen …) verhindern
  raise warning 'push: %', sqlerrm;
end;
$$;
revoke execute on function public.queue_push(uuid, text, text, text, text) from public, anon, authenticated;

-- 4. Alle 5 Minuten: Fälliges gebündelt verschicken
create or replace function public.send_push_later(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    with due as (
      delete from public.push_later l where l.send_after <= p_now returning l.*
    )
    select distinct on (
      d.user_id, d.category,
      case d.category when 'likes' then d.url when 'groups' then d.title when 'showcase' then d.title else d.id::text end
    ) d.*
    from due d
    order by d.user_id, d.category,
      case d.category when 'likes' then d.url when 'groups' then d.title when 'showcase' then d.title else d.id::text end,
      d.created_at desc
  loop
    continue when r.actor_id is not null and public.is_blocked_between(r.user_id, r.actor_id);
    -- Mit den Schaltern von jetzt; um 8:00 ist keine Nachtruhe mehr, die Zeile geht also hinaus
    perform public.queue_push(r.user_id, r.category, r.title, r.body, r.url);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function public.send_push_later(timestamptz) from public, anon, authenticated;


-- 5. Neuigkeiten nur einmal je Konto (gleicher Anlass): Bis hierhin kam dieselbe Neuigkeit als Mitteilung und danach
--    noch einmal als Kater-Konversation, und „gesehen“ galt nur für das eine Gerät. Jetzt merkt sich die Datenbank, wer
--    sie gesehen hat, und die Mitteilung trägt `?neuigkeit=<id>`: Wer sie antippt, hat sie gesehen (src/components/NewsHint.tsx).
create table if not exists public.app_news_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  news_id uuid not null references public.app_news (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, news_id)
);
alter table public.app_news_seen enable row level security;
revoke all on public.app_news_seen from anon, authenticated;
grant select, insert on public.app_news_seen to authenticated;
drop policy if exists app_news_seen_read on public.app_news_seen;
create policy app_news_seen_read on public.app_news_seen for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists app_news_seen_write on public.app_news_seen;
create policy app_news_seen_write on public.app_news_seen for insert to authenticated
  with check (user_id = (select auth.uid()));

create or replace function public.push_on_news()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_url text := coalesce(new.url, '/');
begin
  if new.published_at is null or (tg_op = 'UPDATE' and old.published_at is not null) then return new; end if;
  v_url := v_url || case when v_url like '%?%' then '&' else '?' end || 'neuigkeit=' || new.id;
  for v_user in select s.user_id from public.profile_settings s where s.push and s.push_news loop
    perform public.queue_push(v_user, 'news', 'Neu: ' || new.title, new.body, v_url);
  end loop;
  return new;
exception when others then
  raise warning 'push news: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_news() from public, anon, authenticated;

select cron.schedule('push-nach-der-nachtruhe', '*/5 * * * *', 'select public.send_push_later()');
