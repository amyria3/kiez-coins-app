-- Neue Funktionen melden (Maria Arkadieff, 23.12.2026, Thread „Fehlende Benachrichtigungen nachrüsten“: „weiter
-- müssen wir benachrichtigen, wenn eine neue Funktion verfügbar ist und aktualisieren“).
--
-- * Tabelle `app_news`: eine Zeile je Neuigkeit (Titel, Text, Link in die App, nötige App-Version). Angelegt wird sie
--   im SQL-Editor; verschickt wird sie erst, wenn `published_at` gesetzt ist. Das ist die Freigabe, denn sie geht an alle.
-- * Beim Freigeben: Push an alle mit Hauptschalter und Schalter „Neue Funktionen“ (`push_news`, startet an), Titel
--   „Neu: …“. Die App zeigt die neueste ungelesene Meldung außerdem einmal als Konversation mit dem Kater, mit
--   „Aktualisieren“, wenn die installierte App älter ist als `app_version` (src/components/NewsHint.tsx).
-- * Gelesen werden nur freigegebene Meldungen, schreiben kann nur der SQL-Editor (service_role).
--
-- Beispiel:
--   insert into public.app_news (title, body, url, app_version)
--   values ('Knöpfe in Mitteilungen', 'Erinnerungen direkt aus der Mitteilung abhaken.', '/routine', '1.0.2');
--   update public.app_news set published_at = now() where id = '<id>';
--
-- Voraussetzung: 20261222000900_push_moderation_weiterposten. Läuft auch mehrfach ohne Fehler.

-- 1. Schalter
alter table public.profile_settings add column if not exists push_news boolean not null default true;

-- 2. Neue Art in der Warteschlange
alter table public.push_outbox drop constraint if exists push_outbox_category_check;
alter table public.push_outbox add constraint push_outbox_category_check
  check (category in ('messages', 'challenges', 'friends', 'showcase', 'mentions', 'comments', 'reminders', 'likes',
                      'groups', 'moderation', 'crosspost', 'news'));

-- 3. queue_push kennt die neue Art (sonst unverändert gegenüber 20261222000900)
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
             when 'news' then s.push_news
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

-- 4. Neuigkeiten
create table if not exists public.app_news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 300),
  -- Seite in der App, z. B. /routine; leer: keine
  url text check (url is null or url ~ '^/'),
  -- Nötige App-Version auf iPhone und Android (z. B. 1.0.2); leer: geht mit jeder
  app_version text check (app_version is null or app_version ~ '^[0-9]+(\.[0-9]+){0,2}$'),
  published_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.app_news enable row level security;
revoke all on public.app_news from anon, authenticated;
grant select on public.app_news to authenticated;
drop policy if exists app_news_read on public.app_news;
create policy app_news_read on public.app_news for select to authenticated using (published_at is not null);

-- 5. Beim Freigeben an alle
create or replace function public.push_on_news()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if new.published_at is null or (tg_op = 'UPDATE' and old.published_at is not null) then return new; end if;
  for v_user in select s.user_id from public.profile_settings s where s.push and s.push_news loop
    perform public.queue_push(v_user, 'news', 'Neu: ' || new.title, new.body, coalesce(new.url, '/'));
  end loop;
  return new;
exception when others then
  raise warning 'push news: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_news() from public, anon, authenticated;
drop trigger if exists app_news_push on public.app_news;
create trigger app_news_push after insert or update of published_at on public.app_news
  for each row execute function public.push_on_news();
