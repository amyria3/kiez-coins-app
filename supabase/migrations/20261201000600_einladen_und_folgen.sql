-- Einladen und Folgen (Daria, 2026-12-01)
--
-- 1. „In die Gruppe einladen“ zeigt alle, die die Gründer:in schon kennt (Entscheidung „Alle, die Du schon kennst“):
--    bestätigte Freund:innen, angenommene Follower:innen des Schaufensters dieser Gruppe (nur „Auf Anfrage“; bei einem
--    öffentlichen Schaufenster folgen auch Fremde) und Mitglieder ihrer anderen Gruppen.
--    Suche nach Namen nur unter diesen. Fremde kommen weiter per Link oder Code der Gruppe.
-- 2. „Folgen auf Anfrage“: Bei einem Schaufenster, das nicht öffentlich ist, heißt Zugang anfragen jetzt „Diesem
--    Schaufenster folgen, Anfragen“. Wer angenommen wird (oder per Code beitritt), folgt dem Schaufenster. Wer nicht mehr
--    folgt, verliert den Zugang wieder. „Gast“ und „Follower:in“ sind damit bei diesen Schaufenstern dasselbe.
-- Voraussetzung: 20261201000400_team_einladung.sql. Läuft auch mehrfach ohne Fehler.

-- Wen die Gründer:in schon kennt, ohne sich selbst, ohne Mitglieder, ohne Sperren
create or replace function public.known_for_group(p_group uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user <> auth.uid()
     and not public.is_blocked_between(auth.uid(), p_user)
     and (
       exists (
         select 1 from public.friendships f
          where f.status = 'accepted'
            and ((f.requester_id = auth.uid() and f.addressee_id = p_user) or (f.requester_id = p_user and f.addressee_id = auth.uid()))
       )
       or exists (
         select 1 from public.showcases s join public.showcase_guests sg on sg.showcase_id = s.id
          where s.group_id = p_group and sg.user_id = p_user and sg.status = 'accepted'
       )
       or exists (
         select 1 from public.group_members mine join public.group_members other on other.group_id = mine.group_id
          where mine.user_id = auth.uid() and other.user_id = p_user and mine.group_id <> p_group
       )
     );
$$;
revoke execute on function public.known_for_group(uuid, uuid) from public, anon, authenticated;

-- Liste für „In die Gruppe einladen“: nur für die Gründer:in
create or replace function public.group_invite_candidates(p_group uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
      from public.friendships f
     where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
    union
    select sg.user_id from public.showcases s join public.showcase_guests sg on sg.showcase_id = s.id
     where s.group_id = p_group and sg.status = 'accepted'
    union
    select other.user_id from public.group_members mine join public.group_members other on other.group_id = mine.group_id
     where mine.user_id = auth.uid() and mine.group_id <> p_group
  )
  select p.id from people p
   where exists (select 1 from public.groups g where g.id = p_group and g.founder_id = auth.uid())
     and p.id <> auth.uid()
     and not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = p.id)
     and not public.is_blocked_between(auth.uid(), p.id);
$$;
revoke execute on function public.group_invite_candidates(uuid) from public, anon;
grant execute on function public.group_invite_candidates(uuid) to authenticated;

-- Wie 20261201000400, nur die Prüfung „nur Freund:innen“ ist jetzt „nur, wen Du kennst“
create or replace function public.invite_to_group(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.groups g where g.id = p_group_id and g.founder_id = auth.uid()) then
    perform public.group_error('Nur die Gründer:in lädt in die Gruppe ein.', 'not_founder');
  end if;
  if not public.known_for_group(p_group_id, p_user_id) then
    perform public.group_error('Diese Person kannst Du hier nicht einladen. Schick ihr den Link oder Code der Gruppe.', 'not_known');
  end if;
  if exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = p_user_id) then
    return;
  end if;
  if (select count(*) from public.group_members m where m.group_id = p_group_id) >= 13 then
    perform public.group_error('Die Gruppe ist voll. Mehr als 13 Mitglieder geht nicht.', 'group_full');
  end if;
  insert into public.group_invites (group_id, user_id, invited_by) values (p_group_id, p_user_id, auth.uid())
    on conflict (group_id, user_id) do nothing;
  if found then
    perform public.queue_push(p_user_id, 'friends', 'Einladung in die Gruppe',
      public.push_name(auth.uid()) || ' lädt Dich in die Gruppe ' || public.group_invite_label(p_group_id) || ' ein.', '/groups');
  end if;
end;
$$;
revoke execute on function public.invite_to_group(uuid, uuid) from public, anon;
grant execute on function public.invite_to_group(uuid, uuid) to authenticated;

-- Angenommen heißt folgen. Ohne Push „Neue Follower:in“: Das Team hat ja gerade selbst angenommen. Das Signal dafür ist
-- eine Einstellung nur für diese Transaktion (kein Abschalten des Triggers, das würde die Tabelle sperren).
create or replace function public.push_on_showcase_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  s public.showcases;
  v_founder uuid;
begin
  if current_setting('kiezcoins.quiet_follow', true) = 'on' then return new; end if;
  select * into s from public.showcases where id = new.showcase_id;
  select g.founder_id into v_founder from public.groups g where g.id = s.group_id;
  perform public.queue_push(v_founder, 'showcase', 'Neue Follower:in',
    public.push_name(new.user_id) || ' folgt jetzt „' || s.name || '“.', '/schaufenster/' || s.id);
  return new;
end;
$$;

create or replace function public.follow_when_accepted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'accepted' then
    perform set_config('kiezcoins.quiet_follow', 'on', true);
    insert into public.showcase_follows (showcase_id, user_id) values (new.showcase_id, new.user_id)
      on conflict (showcase_id, user_id) do nothing;
    perform set_config('kiezcoins.quiet_follow', 'off', true);
  end if;
  return new;
end;
$$;
revoke execute on function public.follow_when_accepted() from public, anon, authenticated;
drop trigger if exists showcase_guests_follow on public.showcase_guests;
create trigger showcase_guests_follow after insert or update of status on public.showcase_guests
  for each row execute function public.follow_when_accepted();

-- Nicht mehr folgen heißt bei „Auf Anfrage“ auch: kein Zugang mehr
create or replace function public.unfollow_drops_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.showcase_guests g
   where g.showcase_id = old.showcase_id and g.user_id = old.user_id
     and exists (select 1 from public.showcases s where s.id = old.showcase_id and s.visibility <> 'public');
  return old;
end;
$$;
revoke execute on function public.unfollow_drops_access() from public, anon, authenticated;
drop trigger if exists showcase_follows_drop_access on public.showcase_follows;
create trigger showcase_follows_drop_access after delete on public.showcase_follows
  for each row execute function public.unfollow_drops_access();

-- Wer schon angenommen ist, folgt ab jetzt auch (einmalig, ohne Push)
do $$
begin
  perform set_config('kiezcoins.quiet_follow', 'on', true);
  insert into public.showcase_follows (showcase_id, user_id)
    select g.showcase_id, g.user_id from public.showcase_guests g where g.status = 'accepted'
    on conflict (showcase_id, user_id) do nothing;
  perform set_config('kiezcoins.quiet_follow', 'off', true);
end;
$$;
