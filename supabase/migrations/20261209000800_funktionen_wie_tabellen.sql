-- Funktionen geben nicht mehr heraus als die Tabellen dahinter (Maria Arkadieff, 09.12.2026: „Dann lass mal bitte
-- auch alle anderen vergleichbaren Abfragen abchecken“, nach der Prüfung der Digitalen Visitenkarte). Geprüft als Gast
-- und als angemeldete Person ohne Bezug, an der Abfrage:
--
-- 1. Die Schaufenster-Suche findet „Demokratisch“ und „Etwas exklusiver“, nie „Konspirativ“ („Niemand findet Dein
--    Schaufenster“).
-- 2. are_friends und is_blocked_between sind nur noch intern aufrufbar. Die Leseregeln nehmen are_friends_own und
--    is_blocked_between_own: Sie antworten nur, wenn die fragende Person selbst a oder b ist, so wie die Tabellen
--    friendships und blocks nur die eigenen Zeilen zeigen.
-- 3. challenge_likers und like_counts antworten nur zu Posts, die man lesen darf (can_read_challenge).
-- 4. profiles.banned_at und profiles.ban_reason liest nur noch die Moderation im SQL-Editor; die App braucht sie nicht.
--
-- Was die App zeigt, ändert sich nicht. Läuft auch mehrfach ohne Fehler.

-- 1. Schaufenster-Suche ohne konspirative Schaufenster
create or replace function public.schaufenster_suche(p_query text, p_limit int default 50)
returns table (id uuid, name text, slug text, logo_path text, kiez text, about text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  with q as (
    select '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select s.id, s.name, s.slug, s.logo_path, s.kiez, s.about,
         case when public.can_see_showcase(s.id) and (not ('address' = any(s.card_only)) or public.is_showcase_follower(s.id)) then s.lat::double precision end,
         case when public.can_see_showcase(s.id) and (not ('address' = any(s.card_only)) or public.is_showcase_follower(s.id)) then s.lng::double precision end
    from public.showcases s, q
   where (select auth.uid()) is not null
     and char_length(btrim(coalesce(p_query, ''))) >= 2
     and s.visibility in ('public', 'invite')
     and public.gruppen_feature('schaufenster', s.group_id)
     and (s.name ilike q.pattern or s.kiez ilike q.pattern or s.about ilike q.pattern)
   order by lower(s.name)
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.schaufenster_suche(text, int) from public, anon;
grant execute on function public.schaufenster_suche(text, int) to authenticated;

-- 2. Freundschaft und Blockierung nur für die eigene Person abfragbar
create or replace function public.are_friends_own(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) in (a, b) and public.are_friends(a, b);
$$;
revoke all on function public.are_friends_own(uuid, uuid) from public, anon;
grant execute on function public.are_friends_own(uuid, uuid) to authenticated;

-- Fragt jemand für zwei andere, kommt null: „not null“ ist in einer Regel nie wahr, die Regel lässt dann nichts durch.
create or replace function public.is_blocked_between_own(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) in (a, b) then public.is_blocked_between(a, b) end;
$$;
revoke all on function public.is_blocked_between_own(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_between_own(uuid, uuid) to authenticated;

drop policy if exists "Eigene Nachrichten lesen" on public.messages;
create policy "Eigene Nachrichten lesen" on public.messages for select to authenticated
  using (
    (select auth.uid()) in (sender_id, recipient_id)
    and created_at > now() - interval '1 month'
    and public.are_friends_own(sender_id, recipient_id)
  );

drop policy if exists "Nachricht an Freund:in" on public.messages;
create policy "Nachricht an Freund:in" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.are_friends_own(sender_id, recipient_id)
    and (challenge_id is null or exists (select 1 from public.challenges c where c.id = challenge_id))
  );

drop policy if exists "Lob zollen" on public.praises;
create policy "Lob zollen" on public.praises for insert to authenticated
  with check (giver_id = (select auth.uid()) and not public.is_blocked_between_own(giver_id, receiver_id));

revoke all on function public.are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;

-- 3. Likes nur zu Posts, die man lesen darf. Gleich den Leseregeln auf challenges: („Challenges lesen“ oder
-- „Geschickte private Posts lesen“) und „Schaufenster-Posts lesen“. Ändert sich eine davon, hier mitziehen.
create or replace function public.can_read_challenge(p_challenge uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.challenges c
     where c.id = p_challenge
       and (
         (
           (c.status not in ('draft', 'deleted') or c.author_id = (select auth.uid()))
           and (c.visibility = 'public' or c.author_id = (select auth.uid()))
           and (c.group_id is null or public.is_group_member(c.group_id))
         )
         or (
           c.visibility = 'private' and c.group_id is null and not coalesce(c.very_private, false)
           and c.status not in ('draft', 'deleted') and public.post_sent_to_me(c.id, c.author_id)
         )
       )
       and (c.showcase_id is null or c.author_id = (select auth.uid()) or public.can_see_showcase(c.showcase_id))
  );
$$;
revoke all on function public.can_read_challenge(uuid) from public, anon, authenticated;

create or replace function public.challenge_likers(p_challenge_id uuid)
returns table (user_id uuid, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.user_id, l.created_at
    from public.likes l
   where l.challenge_id = p_challenge_id
     and public.can_read_challenge(p_challenge_id)
     and not exists (
       select 1 from public.blocks b
        where b.blocker_id = (select auth.uid()) and b.blocked_id = l.user_id
     )
   order by l.created_at desc;
$$;
revoke execute on function public.challenge_likers(uuid) from public, anon;
grant execute on function public.challenge_likers(uuid) to authenticated;

create or replace function public.like_counts(p_ids uuid[])
returns table (challenge_id uuid, n integer)
language sql stable security definer set search_path = '' as $$
  select l.challenge_id, count(*)::integer
    from public.likes l
   where l.challenge_id in (select i.id from unnest(p_ids) as i(id) where public.can_read_challenge(i.id))
   group by l.challenge_id;
$$;
revoke execute on function public.like_counts(uuid[]) from public, anon;
grant execute on function public.like_counts(uuid[]) to authenticated;

-- 4. Sperre und Grund der Moderation nicht mehr für alle lesbar
revoke select on public.profiles from authenticated;
grant select (id, handle, avatar_path, kiez, is_group, can_offer_bounties, created_at, bio, website, gender, is_test)
  on public.profiles to authenticated;
