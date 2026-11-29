-- Erwähnungen in Posts und Kommentaren (Daria, 2026-11-29: Verlinkungen in Posts „sollte aber entstehen“).
--
-- Wer im Text eines Posts oder Kommentars „@Deckname“ schreibt, erwähnt diese Person. Die App schreibt den Namen
-- wie bisher nur in den Text (src/lib/mentions.ts). Die Datenbank liest die Namen beim Speichern selbst heraus,
-- so gilt es auch für Posts, die eine KI über die Schnittstelle schreibt.
--
-- * `public.mentions`: eine Zeile je erwähnter Person, je Post (comment_id leer) oder je Kommentar. Nur Personen,
--   die den Post auch sehen dürfen. Die App lädt daraus die Profile, damit der Name verlinkt werden kann.
-- * Neue Erwähnung: Push in der Art `mentions` (eigener Schalter unter Dein Konto › Benachrichtigungen, startet an).
-- * Post wird bearbeitet: neue Namen kommen dazu und bekommen eine Nachricht, gestrichene fallen weg. Wird der Post
--   privat, gelöscht oder wieder Entwurf, fallen alle Erwähnungen des Posts weg; ein späteres Veröffentlichen meldet
--   sie neu.
-- * Kommentare werden nicht bearbeitet, die Erwähnung entsteht beim Schreiben.
--
-- Gleiche Regel wie in der App (splitMentions): „@“ am Anfang oder nach einem Leerzeichen, Name ohne Groß- und
-- Kleinschreibung, danach kein Buchstabe, keine Ziffer, kein „_“. Längere Namen gewinnen („@Simon the Cat“ erwähnt
-- nicht auch „Simon“).
--
-- Voraussetzung: 20261116000300_push, 20261110000400_schaufenster, 20261107000100_text_posts. Läuft auch mehrfach ohne Fehler.

-- 1. Schalter und Art für Push
alter table public.profile_settings add column if not exists push_mentions boolean not null default true;

alter table public.push_outbox drop constraint if exists push_outbox_category_check;
alter table public.push_outbox add constraint push_outbox_category_check
  check (category in ('messages', 'challenges', 'friends', 'showcase', 'mentions'));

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

-- 2. Tabelle
create table if not exists public.mentions (
  id bigint generated always as identity primary key,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique nulls not distinct (challenge_id, comment_id, user_id)
);
create index if not exists mentions_user_idx on public.mentions (user_id, created_at desc);
create index if not exists mentions_comment_idx on public.mentions (comment_id) where comment_id is not null;
alter table public.mentions enable row level security;
revoke all on public.mentions from anon, authenticated;
grant select on public.mentions to authenticated;
-- Lesen darf, wer den Post sieht (die Regeln von challenges gelten in der Unterabfrage mit)
drop policy if exists "Erwähnungen lesen" on public.mentions;
create policy "Erwähnungen lesen" on public.mentions for select to authenticated
  using (exists (select 1 from public.challenges c where c.id = challenge_id));

-- 3. Namen aus einem Text lesen
create or replace function public.mentioned_profiles(p_text text)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with t as (select coalesce(p_text, '') as s),
  cand as (
    select p.id, lower(btrim(p.handle)) as h
      from public.profiles p, t
     where strpos(t.s, '@') > 0
       and btrim(coalesce(p.handle, '')) <> ''
       and not coalesce(p.is_group, false)
       and strpos(lower(t.s), '@' || lower(btrim(p.handle))) > 0
  ),
  at as (
    select i from t, generate_series(1, length(t.s)) i
     where exists (select 1 from cand)
       and substr(t.s, i, 1) = '@'
       and (i = 1 or substr(t.s, i - 1, 1) ~ '\s')
  ),
  hit as (
    select distinct on (at.i) c.id
      from at, cand c, t
     where lower(substr(t.s, at.i + 1, length(c.h))) = c.h
       and substr(t.s, at.i + 1 + length(c.h), 1) !~ '[[:alnum:]_]'
     order by at.i, length(c.h) desc
  )
  select distinct id from hit;
$$;
revoke execute on function public.mentioned_profiles(text) from public, anon, authenticated;

-- Sieht diese Person den Post? Wie die Regeln „Challenges lesen“ und „Schaufenster-Posts lesen“, nur für p_user
create or replace function public.post_visible_to(p_user uuid, c public.challenges)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select c.status not in ('draft', 'deleted')
     and c.visibility = 'public'
     and (c.group_id is null or exists (select 1 from public.group_members m where m.group_id = c.group_id and m.user_id = p_user))
     and (
       c.showcase_id is null
       or exists (
         select 1 from public.showcases s
          where s.id = c.showcase_id
            and (
              s.visibility = 'public'
              or exists (select 1 from public.group_members m where m.group_id = s.group_id and m.user_id = p_user)
              or exists (select 1 from public.showcase_guests g where g.showcase_id = s.id and g.user_id = p_user and g.status = 'accepted')
            )
       )
     )
     and not public.is_blocked_between(p_user, c.author_id);
$$;
revoke execute on function public.post_visible_to(uuid, public.challenges) from public, anon, authenticated;

-- Kurzer Text für die Nachricht
create or replace function public.mention_snippet(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g'), 120);
$$;
revoke execute on function public.mention_snippet(text) from public, anon, authenticated;

-- 4. Post: Erwähnungen abgleichen
create or replace function public.sync_post_mentions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text;
  v_user uuid;
  v_actor uuid := coalesce(auth.uid(), new.author_id);
begin
  v_text := concat_ws(' ', new.title, new.body, new.before_text, new.after_text, array_to_string(new.pages, ' '), new.report_note);
  -- Nicht (mehr) sichtbar oder ohne „@“: alle Erwähnungen des Posts weg
  delete from public.mentions m
   where m.challenge_id = new.id and m.comment_id is null
     and (
       new.status in ('draft', 'deleted') or new.visibility <> 'public'
       or m.user_id not in (select public.mentioned_profiles(v_text))
       or not public.post_visible_to(m.user_id, new)
     );
  if new.status in ('draft', 'deleted') or new.visibility <> 'public' or strpos(v_text, '@') = 0 then
    return new;
  end if;
  for v_user in
    insert into public.mentions (challenge_id, user_id)
    select new.id, p from public.mentioned_profiles(v_text) p
     where p <> new.author_id and public.post_visible_to(p, new)
    on conflict do nothing
    returning user_id
  loop
    perform public.queue_push(v_user, 'mentions', public.push_name(v_actor) || ' hat Dich erwähnt',
      coalesce(nullif(btrim(new.title), ''), public.mention_snippet(concat_ws(' ', new.body, new.before_text, array_to_string(new.pages, ' ')))),
      '/challenge/' || new.id);
  end loop;
  return new;
exception when others then
  -- Erwähnungen dürfen das Speichern des Posts nie verhindern
  raise warning 'mentions: %', sqlerrm;
  return new;
end;
$$;
drop trigger if exists challenges_mentions on public.challenges;
create trigger challenges_mentions
  after insert or update of title, body, before_text, after_text, pages, report_note, status, visibility, group_id
  on public.challenges
  for each row execute function public.sync_post_mentions();

-- 5. Kommentar: Erwähnungen beim Schreiben
create or replace function public.add_comment_mentions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  v_user uuid;
begin
  if strpos(new.body, '@') = 0 then return new; end if;
  select * into c from public.challenges where id = new.challenge_id;
  for v_user in
    insert into public.mentions (challenge_id, comment_id, user_id)
    select new.challenge_id, new.id, p from public.mentioned_profiles(new.body) p
     where p <> new.author_id and public.post_visible_to(p, c)
    on conflict do nothing
    returning user_id
  loop
    perform public.queue_push(v_user, 'mentions', public.push_name(new.author_id) || ' hat Dich erwähnt',
      public.mention_snippet(new.body), '/challenge/' || new.challenge_id || '?kommentare=1');
  end loop;
  return new;
exception when others then
  raise warning 'mentions: %', sqlerrm;
  return new;
end;
$$;
drop trigger if exists comments_mentions on public.comments;
create trigger comments_mentions after insert on public.comments for each row execute function public.add_comment_mentions();

-- 6. Bestehende Posts und Kommentare einmal einlesen, ohne Nachrichten
insert into public.mentions (challenge_id, user_id)
select c.id, p
  from public.challenges c,
       lateral public.mentioned_profiles(concat_ws(' ', c.title, c.body, c.before_text, c.after_text, array_to_string(c.pages, ' '), c.report_note)) p
 where p <> c.author_id and public.post_visible_to(p, c)
on conflict do nothing;
insert into public.mentions (challenge_id, comment_id, user_id)
select k.challenge_id, k.id, p
  from public.comments k
  join public.challenges c on c.id = k.challenge_id,
       lateral public.mentioned_profiles(k.body) p
 where p <> k.author_id and public.post_visible_to(p, c)
on conflict do nothing;
