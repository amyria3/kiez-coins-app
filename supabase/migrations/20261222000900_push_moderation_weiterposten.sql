-- Push an die Moderation bei neuen Meldungen und bei gescheitertem Weiterposten (Maria Arkadieff, 22.12.2026,
-- Thread „Fehlende Benachrichtigungen nachrüsten“: beide Fragen mit „Ja“ beantwortet).
--
-- * Neue Meldung einer Challenge oder Person → an alle in `moderators` (neue Art `moderation`, Schalter
--   „Meldungen“, den nur Moderator:innen sehen). Wer meldet, bleibt in der Nachricht ungenannt.
-- * Weiterposten eines Posts oder Termins scheitert (Status `error`) → an die Person, die weitergepostet hat (neue
--   Art `crosspost`, Schalter „Weiterposten“, sichtbar mit der Funktion Weiterposten). Das Weiterposten läuft auch
--   weiter, wenn man die App schon verlassen hat; bisher stand der Fehler nur am Post.
-- Beide Schalter starten an (AGENTS.md: keine Funktion ist von Anfang an aus).
--
-- Voraussetzung: 20261222000200_push_luecken. Läuft auch mehrfach ohne Fehler.

-- 1. Schalter
alter table public.profile_settings
  add column if not exists push_moderation boolean not null default true,
  add column if not exists push_crosspost boolean not null default true;

-- 2. Neue Arten in der Warteschlange
alter table public.push_outbox drop constraint if exists push_outbox_category_check;
alter table public.push_outbox add constraint push_outbox_category_check
  check (category in ('messages', 'challenges', 'friends', 'showcase', 'mentions', 'comments', 'reminders', 'likes',
                      'groups', 'moderation', 'crosspost'));

-- 3. queue_push kennt die neuen Arten (sonst unverändert gegenüber 20261222000200)
create or replace function public.queue_push(p_user uuid, p_category text, p_title text, p_body text, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_actor uuid := auth.uid();
begin
  if p_user is null or p_user = v_actor then return; end if;
  if v_actor is not null and public.is_blocked_between(p_user, v_actor) then return; end if;
  if not exists (
    select 1 from public.profile_settings s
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
             else false
           end
  ) then return; end if;
  if not exists (select 1 from public.push_subscriptions d where d.user_id = p_user) then return; end if;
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

-- 4. Neue Meldungen an die Moderation
create or replace function public.push_report_reason(p_reason text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- Wie in der Moderation (src/app/moderation.tsx)
  select case p_reason
    when 'discrimination' then 'Diskriminierung'
    when 'harassment' then 'Belästigung oder Bedrohung'
    when 'violence' then 'Gewalt'
    when 'dangerous' then 'Gefährliche Aufgabe'
    when 'illegal' then 'Rechtswidrig'
    when 'not_paid' then 'Coins nicht gezahlt'
    when 'abusive' then 'Unfreundlich oder bedrohlich'
    when 'spam' then 'Spam'
    else 'Etwas anderes'
  end;
$$;
revoke execute on function public.push_report_reason(text) from public, anon, authenticated;

create or replace function public.push_on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mod uuid;
  v_body text;
begin
  if tg_table_name = 'challenge_reports' then
    v_body := 'Ein Post wurde gemeldet: ' || public.push_report_reason(new.reason) || '.';
  else
    v_body := public.push_name(new.reported_id) || ' wurde gemeldet: ' || public.push_report_reason(new.reason) || '.';
  end if;
  for v_mod in select m.user_id from public.moderators m loop
    perform public.queue_push(v_mod, 'moderation', 'Neue Meldung', v_body, '/moderation');
  end loop;
  return new;
exception when others then
  raise warning 'push report: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_report() from public, anon, authenticated;
drop trigger if exists challenge_reports_push on public.challenge_reports;
create trigger challenge_reports_push after insert on public.challenge_reports
  for each row execute function public.push_on_report();
drop trigger if exists user_reports_push on public.user_reports;
create trigger user_reports_push after insert on public.user_reports
  for each row execute function public.push_on_report();

-- 5. Weiterposten gescheitert
create or replace function public.push_platform_label(p_platform text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- Wie in der App (src/data/crosspost.ts, CROSSPOST_PLATFORMS)
  select case p_platform
    when 'bluesky' then 'Bluesky'
    when 'mastodon' then 'Mastodon'
    when 'instagram' then 'Instagram'
    when 'facebook' then 'Facebook'
    when 'linkedin' then 'LinkedIn'
    when 'telegram' then 'Telegram'
    else p_platform
  end;
$$;
revoke execute on function public.push_platform_label(text) from public, anon, authenticated;

create or replace function public.push_on_crosspost_error()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  e public.showcase_events;
  v_what text;
  v_url text;
begin
  if new.status <> 'error' or (tg_op = 'UPDATE' and old.status = 'error') then return new; end if;
  if tg_table_name = 'crosspost_posts' then
    select * into c from public.challenges where id = new.challenge_id;
    if c.id is null then return new; end if;
    v_what := public.push_title(c);
    v_url := '/challenge/' || c.id;
  else
    select * into e from public.showcase_events where id = new.event_id;
    if e.id is null then return new; end if;
    v_what := '„' || coalesce(nullif(btrim(e.title), ''), 'Termin') || '“';
    v_url := '/schaufenster/' || e.showcase_id;
  end if;
  perform public.queue_push(new.user_id, 'crosspost', 'Weiterposten hat nicht geklappt',
    v_what || ' ist nicht bei ' || public.push_platform_label(new.platform) || ' angekommen.', v_url);
  return new;
exception when others then
  raise warning 'push crosspost: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_crosspost_error() from public, anon, authenticated;
drop trigger if exists crosspost_posts_push on public.crosspost_posts;
create trigger crosspost_posts_push after insert or update of status on public.crosspost_posts
  for each row execute function public.push_on_crosspost_error();
drop trigger if exists crosspost_event_posts_push on public.crosspost_event_posts;
create trigger crosspost_event_posts_push after insert or update of status on public.crosspost_event_posts
  for each row execute function public.push_on_crosspost_error();
