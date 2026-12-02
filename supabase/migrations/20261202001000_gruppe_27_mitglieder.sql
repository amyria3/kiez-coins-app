-- Gruppen haben jetzt bis zu 27 Mitglieder statt 13 (Daria, 02.12.2026).
--
-- Die Grenze steht ab hier an genau einer Stelle: `group_max_members()`. Die Prüfung samt Sperre und Fehlermeldung
-- macht `check_group_room()`. Die fünf Wege in eine Gruppe rufen nur noch diese Prüfung auf, statt die Zahl je selbst
-- zu kennen: Beitreten mit Code, Einladung senden und annehmen, Beitritt anfragen und Anfrage annehmen.
-- In der App steht dieselbe Zahl als `MAX_MEMBERS` (src/data/groups.ts); tests/gruppenGrenze.test.ts hält beide gleich.
--
-- Die übrigen Funktionen sind unverändert aus 20261021000100 (join_group), 20261201000400 (accept_group_invite),
-- 20261201000600 (invite_to_group) und 20261202000600 (request_group_join, answer_group_join) übernommen.
-- Voraussetzung: 20261202000600. Läuft auch ein zweites Mal ohne Fehler.

create or replace function public.group_max_members()
returns integer language sql immutable set search_path = '' as $$
  select 27;
$$;
grant execute on function public.group_max_members() to authenticated;

-- Sperrt die Gruppe bis zum Ende der Transaktion, damit zwei gleichzeitige Beitritte die Grenze nicht überholen
create or replace function public.check_group_room(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.groups g where g.id = p_group for update;
  if (select count(*) from public.group_members m where m.group_id = p_group) >= public.group_max_members() then
    perform public.group_error(
      format('Die Gruppe ist voll. Mehr als %s Mitglieder geht nicht.', public.group_max_members()), 'group_full');
  end if;
end;
$$;
revoke all on function public.check_group_room(uuid) from public, anon, authenticated;

create or replace function public.join_group(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select g.id into v_id from public.groups g where g.invite_code = upper(btrim(p_code));
  if v_id is null then
    perform public.group_error('Diesen Code gibt es nicht. Prüf ihn noch einmal.', 'code_unknown');
  end if;
  if exists (select 1 from public.group_members m where m.group_id = v_id and m.user_id = auth.uid()) then
    return v_id;
  end if;
  perform public.check_group_slot();
  perform public.check_group_room(v_id);
  insert into public.group_members (group_id, user_id) values (v_id, auth.uid());
  return v_id;
end;
$$;

create or replace function public.accept_group_invite(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by uuid;
begin
  select i.invited_by into v_by from public.group_invites i where i.group_id = p_group_id and i.user_id = auth.uid();
  if v_by is null then
    perform public.group_error('Diese Einladung gibt es nicht mehr.', 'invite_unknown');
  end if;
  if not exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = auth.uid()) then
    perform public.check_group_slot();
    perform public.check_group_room(p_group_id);
    insert into public.group_members (group_id, user_id, can_post_showcase) values (p_group_id, auth.uid(), true);
  end if;
  delete from public.group_invites i where i.group_id = p_group_id and i.user_id = auth.uid();
  perform public.queue_push(v_by, 'friends', 'Einladung angenommen',
    public.push_name(auth.uid()) || ' ist jetzt im Team von ' || public.group_invite_label(p_group_id) || '.', '/groups/' || p_group_id);
end;
$$;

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
  perform public.check_group_room(p_group_id);
  insert into public.group_invites (group_id, user_id, invited_by) values (p_group_id, p_user_id, auth.uid())
    on conflict (group_id, user_id) do nothing;
  if found then
    perform public.queue_push(p_user_id, 'friends', 'Einladung in die Gruppe',
      public.push_name(auth.uid()) || ' lädt Dich in die Gruppe ' || public.group_invite_label(p_group_id) || ' ein.', '/groups');
  end if;
end;
$$;

create or replace function public.request_group_join(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
begin
  select * into g from public.groups where id = p_group;
  if g.id is null or g.visibility <> 'invite' then
    perform public.group_error('Diese Gruppe nimmt keine Anfragen an. Beitreten geht nur mit Code oder Einladung.', 'no_requests');
  end if;
  if exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid()) then
    return;
  end if;
  perform public.check_group_slot();
  perform public.check_group_room(p_group);
  insert into public.group_join_requests (group_id, user_id) values (p_group, auth.uid()) on conflict do nothing;
  if found then
    perform public.queue_push(g.founder_id, 'friends', 'Anfrage zum Beitritt',
      public.push_name(auth.uid()) || ' möchte „' || g.name || '“ beitreten.', '/groups/' || g.id);
  end if;
end;
$$;

create or replace function public.answer_group_join(p_group uuid, p_user uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
begin
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid() and m.role = 'founder') then
    perform public.group_error('Anfragen beantwortet nur die Gründer:in.', 'not_founder');
  end if;
  if not exists (select 1 from public.group_join_requests r where r.group_id = p_group and r.user_id = p_user) then
    perform public.group_error('Diese Anfrage gibt es nicht mehr. Vielleicht hat die Person sie zurückgezogen.', 'request_unknown');
  end if;
  select * into g from public.groups where id = p_group for update;
  if p_accept and not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = p_user) then
    perform public.check_group_room(p_group);
    if not public.group_slot_free(p_user) then
      perform public.group_error('Diese Person ist schon in 10 Gruppen. Mehr geht nicht.', 'too_many_groups');
    end if;
    insert into public.group_members (group_id, user_id) values (p_group, p_user);
    perform public.queue_push(p_user, 'friends', 'Anfrage angenommen',
      'Du bist jetzt in „' || g.name || '“.', '/groups/' || g.id);
  end if;
  delete from public.group_join_requests r where r.group_id = p_group and r.user_id = p_user;
end;
$$;
