-- Fehlende Auslöser für Push-Nachrichten (Maria, 22.12.2026: liegengebliebene Benachrichtigungen ergänzen).
--
-- Befund vom 20.12.2026: Kein Push bei Likes, Lob, gelösten Rätseln, neuen Posts in der eigenen Gruppe und bei
-- Schaufenstern, denen man folgt. Neu:
-- * Like auf einen Post oder Kommentar → an die Person, die ihn geschrieben hat (Art `likes`, neuer Schalter)
-- * Lob → an die gelobte Person (Art `likes`)
-- * Rätsel gelöst → an die Person, die das Rätsel gestellt hat (Art `challenges`)
-- * Neuer Post in einer Gruppe → an die Mitglieder (Art `groups`, neuer Schalter)
-- * Neuer Post und neuer Termin eines Schaufensters → an die Follower:innen (Art `showcase`)
-- * Termin abgesagt → an alle, die ihn sich gemerkt haben (Art `showcase`)
-- Beide neuen Schalter starten an, wie alle Schalter (AGENTS.md, Daria 08.11.2026).
--
-- Nicht zu oft (Konzept Katerlaute, 21.12.2026: selten = bedeutsam): Likes auf denselben Post oder Kommentar kommen
-- höchstens alle 3 Stunden als eine Nachricht („Ella und 3 anderen gefällt …“), gelöste Rätsel je Post höchstens
-- stündlich, neue Posts derselben Gruppe oder desselben Schaufensters höchstens alle 30 Minuten, dasselbe Lob von
-- derselben Person höchstens einmal am Tag. Wer im Post erwähnt ist, bekommt nur die Erwähnung, nicht noch den
-- Gruppen-Post; wer im Kommentar erwähnt ist, nur die Erwähnung, nicht noch „Neuer Kommentar“. Der Kommentar
-- „Gelöst!“ nach einem Rätsel löst keinen zweiten Push aus.
--
-- Voraussetzung: 20261221000100_push_erinnerungen. Läuft auch mehrfach ohne Fehler.

-- 1. Schalter
alter table public.profile_settings
  add column if not exists push_likes boolean not null default true,
  add column if not exists push_groups boolean not null default true;

-- 2. Neue Arten in der Warteschlange
alter table public.push_outbox drop constraint if exists push_outbox_category_check;
alter table public.push_outbox add constraint push_outbox_category_check
  check (category in ('messages', 'challenges', 'friends', 'showcase', 'mentions', 'comments', 'reminders', 'likes', 'groups'));

-- Für die Prüfung „schon kürzlich geschickt?“
create index if not exists push_outbox_user_recent_idx on public.push_outbox (user_id, category, created_at desc);

-- 3. queue_push kennt die neuen Arten (sonst unverändert gegenüber 20261221000100)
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

-- 4. Schon kürzlich dieselbe Nachricht geschickt? Leere Angaben zählen als „egal“.
create or replace function public.push_sent_recently(
  p_user uuid, p_category text, p_since interval,
  p_url text default null, p_title text default null, p_body text default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.push_outbox o
     where o.user_id = p_user and o.category = p_category and o.created_at > now() - p_since
       and (p_url is null or o.url = p_url)
       and (p_title is null or o.title = left(p_title, 120))
       and (p_body is null or o.body = left(p_body, 300))
  );
$$;
revoke execute on function public.push_sent_recently(uuid, text, interval, text, text, text) from public, anon, authenticated;

-- 5. Likes auf Posts
create or replace function public.push_on_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  v_url text := '/challenge/' || new.challenge_id;
  v_others int;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if c.id is null or c.status in ('draft', 'deleted') or c.author_id = new.user_id then return new; end if;
  if public.push_sent_recently(c.author_id, 'likes', interval '3 hours', v_url) then return new; end if;
  select count(*) - 1 into v_others from public.likes l where l.challenge_id = c.id and l.user_id <> c.author_id;
  perform public.queue_push(c.author_id, 'likes', 'Gefällt mir',
    public.push_name(new.user_id)
      || case when v_others > 0 then ' und ' || v_others || case when v_others = 1 then ' anderen Person' else ' anderen' end else '' end
      || ' gefällt ' || public.push_title(c) || '.',
    v_url);
  return new;
exception when others then
  raise warning 'push like: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_like() from public, anon, authenticated;
drop trigger if exists likes_push on public.likes;
create trigger likes_push after insert on public.likes for each row execute function public.push_on_like();

-- 6. Likes auf Kommentare
create or replace function public.push_on_comment_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.comments;
  c public.challenges;
  v_url text;
begin
  select * into k from public.comments where id = new.comment_id;
  if k.id is null or k.author_id = new.user_id then return new; end if;
  select * into c from public.challenges where id = k.challenge_id;
  if c.id is null or c.status in ('draft', 'deleted') then return new; end if;
  v_url := '/challenge/' || c.id || '?kommentare=1';
  if public.push_sent_recently(k.author_id, 'likes', interval '3 hours', v_url) then return new; end if;
  perform public.queue_push(k.author_id, 'likes', 'Gefällt mir',
    public.push_name(new.user_id) || ' gefällt Dein Kommentar zu ' || public.push_title(c) || '.', v_url);
  return new;
exception when others then
  raise warning 'push comment like: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_comment_like() from public, anon, authenticated;
drop trigger if exists comment_likes_push on public.comment_likes;
create trigger comment_likes_push after insert on public.comment_likes for each row execute function public.push_on_comment_like();

-- 7. Lob
create or replace function public.push_on_praise()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text := public.push_name(new.giver_id) || ' zollt Dir Lob.';
begin
  -- Loben, zurücknehmen, wieder loben: höchstens einmal am Tag dieselbe Nachricht
  if public.push_sent_recently(new.receiver_id, 'likes', interval '1 day', null, null, v_body) then return new; end if;
  perform public.queue_push(new.receiver_id, 'likes', 'Lob', v_body, '/me');
  return new;
exception when others then
  raise warning 'push praise: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_praise() from public, anon, authenticated;
drop trigger if exists praises_push on public.praises;
create trigger praises_push after insert on public.praises for each row execute function public.push_on_praise();

-- 8. Rätsel gelöst (solve_riddle setzt solved_at)
create or replace function public.push_on_riddle_solved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  v_url text := '/challenge/' || new.challenge_id;
  v_count int;
begin
  if new.solved_at is null or (tg_op = 'UPDATE' and old.solved_at is not null) then return new; end if;
  select * into c from public.challenges where id = new.challenge_id;
  if c.id is null or c.status in ('draft', 'deleted') then return new; end if;
  if public.push_sent_recently(c.author_id, 'challenges', interval '1 hour', v_url, 'Rätsel gelöst') then return new; end if;
  select count(*) into v_count from public.riddle_guesses g where g.challenge_id = c.id and g.solved_at is not null;
  perform public.queue_push(c.author_id, 'challenges', 'Rätsel gelöst',
    public.push_name(new.user_id) || ' hat ' || public.push_title(c) || ' gelöst.'
      || case when v_count > 1 then ' Schon ' || v_count || ' haben es geschafft.' else '' end,
    v_url);
  return new;
exception when others then
  raise warning 'push riddle: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_riddle_solved() from public, anon, authenticated;
drop trigger if exists riddle_guesses_push on public.riddle_guesses;
create trigger riddle_guesses_push after insert or update of solved_at on public.riddle_guesses
  for each row execute function public.push_on_riddle_solved();

-- 9. Kommentare: wie 20261220000200, dazu ohne doppelte Nachricht bei Erwähnung und bei „Gelöst!“
--    (Trigger comments_mentions läuft vor comments_push, die Erwähnungen stehen also schon da)
create or replace function public.push_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  v_text text := public.push_name(new.author_id) || ': ' || left(coalesce(nullif(btrim(new.body), ''), 'Bild'), 100);
  v_url text;
  v_parent_author uuid;
begin
  -- „Gelöst!“ nach einem Rätsel: Die Person hat schon „Rätsel gelöst“ bekommen
  if new.riddle_solved then return new; end if;
  select * into c from public.challenges where id = new.challenge_id;
  if c.id is null then return new; end if;
  v_url := '/challenge/' || c.id || '?kommentare=1';
  if not exists (select 1 from public.mentions m where m.comment_id = new.id and m.user_id = c.author_id) then
    if c.showcase_id is not null then
      perform public.queue_push(c.author_id, 'showcase', 'Neue Frage zu ' || public.push_title(c), v_text, v_url);
    else
      perform public.queue_push(c.author_id, 'comments', 'Neuer Kommentar zu ' || public.push_title(c), v_text, v_url);
    end if;
  end if;
  -- Antwort: an die Person, deren Kommentar beantwortet wurde, wenn sie nicht ohnehin die Autorin des Posts ist
  if new.reply_to_id is not null then
    select author_id into v_parent_author from public.comments where id = new.reply_to_id;
    if v_parent_author is distinct from c.author_id
       and not exists (select 1 from public.mentions m where m.comment_id = new.id and m.user_id = v_parent_author) then
      perform public.queue_push(v_parent_author, 'comments', 'Antwort auf Deinen Kommentar', v_text, v_url);
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.push_on_comment() from public, anon, authenticated;

-- 10. Neuer Post in der Gruppe und im Schaufenster: sobald er für andere erscheint (neu oder aus dem Entwurf)
create or replace function public.push_on_new_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visible boolean := new.status not in ('draft', 'deleted') and new.visibility = 'public';
  v_was boolean := tg_op = 'UPDATE' and old.status not in ('draft', 'deleted') and old.visibility = 'public';
  v_group uuid;
  v_group_name text;
  s public.showcases;
  v_url text := '/challenge/' || new.id;
  v_body text;
  v_title text;
  v_user uuid;
begin
  if not v_visible or v_was then return new; end if;
  if new.group_id is null and new.showcase_id is null then return new; end if;
  v_body := coalesce(nullif(btrim(new.title), ''), public.mention_snippet(concat_ws(' ', new.body, new.before_text, array_to_string(new.pages, ' '))));
  if v_body = '' then v_body := 'Neuer Post von ' || public.push_name(new.author_id); end if;
  if new.showcase_id is not null then
    select * into s from public.showcases where id = new.showcase_id;
  end if;
  -- Gruppe: eigener Gruppen-Post, oder Post des Schaufensters mit „Auch in unserer Gruppe posten“
  v_group := coalesce(new.group_id, case when new.in_group then s.group_id end);
  if v_group is not null then
    select name into v_group_name from public.groups where id = v_group;
    v_title := 'Neu in „' || coalesce(v_group_name, 'Deiner Gruppe') || '“';
    for v_user in select m.user_id from public.group_members m where m.group_id = v_group and m.user_id <> new.author_id loop
      continue when not public.post_visible_to(v_user, new);
      continue when exists (select 1 from public.mentions x where x.challenge_id = new.id and x.comment_id is null and x.user_id = v_user);
      continue when public.push_sent_recently(v_user, 'groups', interval '30 minutes', null, v_title);
      perform public.queue_push(v_user, 'groups', v_title, v_body, v_url);
    end loop;
  end if;
  -- Schaufenster: an die Follower:innen, die nicht schon als Mitglied der Gruppe davon erfahren
  if s.id is not null then
    v_title := 'Neu bei „' || s.name || '“';
    for v_user in select f.user_id from public.showcase_follows f where f.showcase_id = s.id and f.user_id <> new.author_id loop
      continue when exists (select 1 from public.group_members m where m.group_id = s.group_id and m.user_id = v_user);
      continue when not public.post_visible_to(v_user, new);
      continue when exists (select 1 from public.mentions x where x.challenge_id = new.id and x.comment_id is null and x.user_id = v_user);
      continue when public.push_sent_recently(v_user, 'showcase', interval '30 minutes', null, v_title);
      perform public.queue_push(v_user, 'showcase', v_title, v_body, v_url);
    end loop;
  end if;
  return new;
exception when others then
  -- Push darf das Speichern des Posts nie verhindern
  raise warning 'push new post: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_new_post() from public, anon, authenticated;
-- Name nach challenges_mentions (Trigger laufen alphabetisch), damit die Erwähnungen schon eingetragen sind
drop trigger if exists challenges_push_new_post on public.challenges;
create trigger challenges_push_new_post after insert or update of status, visibility on public.challenges
  for each row execute function public.push_on_new_post();

-- 11. Termine im Schaufenster: neu → Follower:innen, abgesagt → alle, die ihn sich gemerkt haben
create or replace function public.push_event_when(p_user uuid, p_at timestamptz)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select to_char(p_at at time zone coalesce(
    (select nullif(s.time_zone, '') from public.profile_settings s where s.user_id = p_user), 'Europe/Berlin'),
    'DD.MM. "um" HH24:MI');
$$;
revoke execute on function public.push_event_when(uuid, timestamptz) from public, anon, authenticated;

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
  end if;
  return new;
exception when others then
  raise warning 'push showcase event: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.push_on_showcase_event() from public, anon, authenticated;
drop trigger if exists showcase_events_push on public.showcase_events;
create trigger showcase_events_push after insert or update of cancelled_at on public.showcase_events
  for each row execute function public.push_on_showcase_event();
