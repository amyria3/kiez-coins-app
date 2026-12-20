-- Push bei Kommentaren und Antworten (Maria, 20.12.2026: „Die App ist sehr leise“).
--
-- Bisher löste ein Kommentar nur auf Posts im Schaufenster eine Push-Nachricht aus. Neu:
-- * Kommentar auf einen eigenen Post → an die Person, die den Post geschrieben hat
-- * Antwort auf einen eigenen Kommentar → an die Person, die den Kommentar geschrieben hat
-- Beides unter der neuen Art `comments` mit eigenem Schalter, wie alle Schalter standardmäßig an.
-- Posts im Schaufenster bleiben unter `showcase` („Neue Frage zu …“). Nie an sich selbst, nie zwischen blockierten
-- Personen (prüft queue_push). Läuft auch mehrfach ohne Fehler.

-- 1. Schalter
alter table public.profile_settings
  add column if not exists push_comments boolean not null default true;

-- 2. Neue Art in der Warteschlange
alter table public.push_outbox drop constraint if exists push_outbox_category_check;
alter table public.push_outbox add constraint push_outbox_category_check
  check (category in ('messages', 'challenges', 'friends', 'showcase', 'mentions', 'comments'));

-- 3. queue_push kennt die neue Art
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

-- 4. Ein Auslöser für alle Kommentare (ersetzt comments_showcase_push)
create or replace function public.push_on_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  v_text text := public.push_name(new.author_id) || ': ' || left(coalesce(nullif(btrim(new.body), ''), 'Bild'), 100);
  v_url text;
  v_parent_author uuid;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if c.id is null then return new; end if;
  v_url := '/challenge/' || c.id || '?kommentare=1';
  if c.showcase_id is not null then
    perform public.queue_push(c.author_id, 'showcase', 'Neue Frage zu ' || public.push_title(c), v_text, v_url);
  else
    perform public.queue_push(c.author_id, 'comments', 'Neuer Kommentar zu ' || public.push_title(c), v_text, v_url);
  end if;
  -- Antwort: an die Person, deren Kommentar beantwortet wurde, wenn sie nicht ohnehin die Autorin des Posts ist
  if new.reply_to_id is not null then
    select author_id into v_parent_author from public.comments where id = new.reply_to_id;
    if v_parent_author is distinct from c.author_id then
      perform public.queue_push(v_parent_author, 'comments', 'Antwort auf Deinen Kommentar', v_text, v_url);
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.push_on_comment() from public, anon, authenticated;

drop trigger if exists comments_showcase_push on public.comments;
drop trigger if exists comments_push on public.comments;
create trigger comments_push after insert on public.comments for each row execute function public.push_on_comment();
drop function if exists public.push_on_showcase_comment();
