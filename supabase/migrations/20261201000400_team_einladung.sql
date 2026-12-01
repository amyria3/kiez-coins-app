-- Team-Einladung (Daria, 2026-12-01, Vorschlag „Schaufenster, Gruppe, Person“, Entscheidung „Eigene Einladung zum
-- Annehmen“): Die Gründer:in wählt unter „Wer darf posten?“ Freund:innen aus. Sie bekommen eine Einladung in die Gruppe
-- des Schaufensters, die sie annehmen oder ablehnen. Nach dem Annehmen sind sie Mitglied und dürfen schon posten.
--
-- * Nur die Gründer:in lädt ein, nur bestätigte Freund:innen, nicht bei Sperre, nicht über 13 Mitglieder.
-- * Annehmen prüft dieselben Grenzen wie der Beitritt per Code (check_group_slot, 13 Mitglieder).
-- * Push an die eingeladene Person (Art `friends`) und nach dem Annehmen an die Gründer:in.
-- * Die Tabelle ist nur über die Funktionen beschreibbar. Lesen dürfen die eingeladene Person und die Gründer:in.
-- Voraussetzung: 20261116000300_push.sql, 20261110000400_schaufenster.sql. Läuft auch mehrfach ohne Fehler.

create table if not exists public.group_invites (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_invites_user_idx on public.group_invites (user_id);
alter table public.group_invites enable row level security;
revoke all on public.group_invites from anon, authenticated;
grant select on public.group_invites to authenticated;
drop policy if exists "Eigene Einladungen lesen" on public.group_invites;
create policy "Eigene Einladungen lesen" on public.group_invites for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.groups g where g.id = group_invites.group_id and g.founder_id = (select auth.uid()))
  );

-- Name, unter dem die Einladung steht: das Schaufenster, sonst die Gruppe
create or replace function public.group_invite_label(p_group uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.name from public.showcases s where s.group_id = p_group), (select g.name from public.groups g where g.id = p_group));
$$;
revoke execute on function public.group_invite_label(uuid) from public, anon, authenticated;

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
  if not exists (
    select 1 from public.friendships f
     where f.status = 'accepted'
       and ((f.requester_id = auth.uid() and f.addressee_id = p_user_id) or (f.requester_id = p_user_id and f.addressee_id = auth.uid()))
  ) or public.is_blocked_between(auth.uid(), p_user_id) then
    perform public.group_error('Einladen kannst Du nur Freund:innen.', 'not_friend');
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

-- Einladung zurückziehen (Gründer:in) oder ablehnen (eingeladene Person)
create or replace function public.withdraw_group_invite(p_group_id uuid, p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.group_invites i
   where i.group_id = p_group_id and i.user_id = p_user_id
     and (i.user_id = auth.uid() or exists (select 1 from public.groups g where g.id = i.group_id and g.founder_id = auth.uid()));
$$;
revoke execute on function public.withdraw_group_invite(uuid, uuid) from public, anon;
grant execute on function public.withdraw_group_invite(uuid, uuid) to authenticated;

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
    perform 1 from public.groups g where g.id = p_group_id for update;
    if (select count(*) from public.group_members m where m.group_id = p_group_id) >= 13 then
      perform public.group_error('Die Gruppe ist voll. Mehr als 13 Mitglieder geht nicht.', 'group_full');
    end if;
    insert into public.group_members (group_id, user_id, can_post_showcase) values (p_group_id, auth.uid(), true);
  end if;
  delete from public.group_invites i where i.group_id = p_group_id and i.user_id = auth.uid();
  perform public.queue_push(v_by, 'friends', 'Einladung angenommen',
    public.push_name(auth.uid()) || ' ist jetzt im Team von ' || public.group_invite_label(p_group_id) || '.', '/groups/' || p_group_id);
end;
$$;
revoke execute on function public.accept_group_invite(uuid) from public, anon;
grant execute on function public.accept_group_invite(uuid) to authenticated;

-- Offene Einladungen an mich, mit Name und Logo des Schaufensters und der einladenden Person
create or replace function public.my_group_invites()
returns table (group_id uuid, label text, logo_path text, showcase_id uuid, invited_by uuid, invited_by_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.group_id, public.group_invite_label(i.group_id), s.logo_path, s.id, i.invited_by, public.push_name(i.invited_by), i.created_at
    from public.group_invites i
    left join public.showcases s on s.group_id = i.group_id
   where i.user_id = auth.uid()
     and not public.is_blocked_between(auth.uid(), i.invited_by)
   order by i.created_at desc;
$$;
revoke execute on function public.my_group_invites() from public, anon;
grant execute on function public.my_group_invites() to authenticated;
