-- Zwei Stufen für Gruppen und „Beitritt anfragen“ (Daria, 02.12.2026, Regel-Dokument „Modell: Gruppe, Schaufenster,
-- Visitenkarte“, https://claude.ai/artifact/QXKxLFGd895pM2iSosqAtu).
--
-- * „Konspirativ“ (visibility 'hidden', Standard): wie bisher. Nur Mitglieder sehen die Gruppe, beitreten geht nur
--   mit Code, Link, QR-Code oder Einladung.
-- * „Etwas exklusiver“ ('invite'): auffindbar. Name, Motto und Zahl der Mitglieder sehen alle in KiezCoins, beitreten
--   geht auf Anfrage. Die Gründer:in nimmt an oder lehnt ab. Code und Einladung gehen weiter ohne Anfrage.
-- * K5 (Daria, 02.12.2026: „Familie, WG und so weiter, das bleiben konspirative Gruppen“): Eine Visitenkarte bezieht
--   sich nur auf eine Gruppe mit „Etwas exklusiver“. Geht die Gruppe zurück auf „Konspirativ“, bleiben die Karten, sind
--   aber nicht mehr erreichbar, bis die Gruppe wieder „Etwas exklusiver“ ist (Daria, 02.12.2026: „ein kleiner Hinweis
--   wie ‚Deine Visitenkarte wäre dann nicht mehr erreichbar‘, und das nur, wenn man eine Visitenkarte hat“).
--
-- Voraussetzung: 20261202000300. Läuft auch ein zweites Mal ohne Fehler.

alter table public.groups add column if not exists visibility text not null default 'hidden';
alter table public.groups drop constraint if exists groups_visibility_check;
alter table public.groups add constraint groups_visibility_check check (visibility in ('hidden', 'invite'));

-- 1. Anfragen -----------------------------------------------------------------------------------------------------

create table if not exists public.group_join_requests (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_join_requests_user_idx on public.group_join_requests (user_id);
alter table public.group_join_requests enable row level security;

-- Lesen: die eigene Anfrage und, für die Gründer:in, die Anfragen an ihre Gruppe. Schreiben nur über die Funktionen.
drop policy if exists "Anfragen lesen" on public.group_join_requests;
create policy "Anfragen lesen" on public.group_join_requests for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.group_members m
       where m.group_id = group_join_requests.group_id and m.user_id = (select auth.uid()) and m.role = 'founder'
    )
  );

-- Ist bei dieser Person noch Platz für eine Gruppe? Wie check_group_slot, aber für jemand anderen (die Gründer:in nimmt an)
create or replace function public.group_slot_free(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (
    select count(*)
      from public.group_members m
      join public.groups g on g.id = m.group_id
     where m.user_id = p_user
       and not (
         g.for_showcase
         and not exists (select 1 from public.group_members o where o.group_id = g.id and o.user_id <> p_user)
       )
  ) < 10;
$$;
revoke all on function public.group_slot_free(uuid) from public, anon, authenticated;

-- Was Nicht-Mitglieder von einer Gruppe sehen. Konspirativ: nichts (null). Mitglieder bekommen nur member = true,
-- alles andere haben sie ohnehin.
create or replace function public.public_group(p_group uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()))
      then jsonb_build_object('id', g.id, 'member', true)
    when g.visibility = 'invite' then jsonb_build_object(
      'id', g.id, 'name', g.name, 'motto', g.motto,
      'members', (select count(*) from public.group_members m where m.group_id = g.id),
      'requested', exists (select 1 from public.group_join_requests r where r.group_id = g.id and r.user_id = (select auth.uid())))
  end
  from public.groups g where g.id = p_group;
$$;
revoke all on function public.public_group(uuid) from public, anon;
grant execute on function public.public_group(uuid) to authenticated;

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
  if (select count(*) from public.group_members m where m.group_id = p_group) >= 13 then
    perform public.group_error('Die Gruppe ist voll. Mehr als 13 Mitglieder geht nicht.', 'group_full');
  end if;
  insert into public.group_join_requests (group_id, user_id) values (p_group, auth.uid()) on conflict do nothing;
  if found then
    perform public.queue_push(g.founder_id, 'friends', 'Anfrage zum Beitritt',
      public.push_name(auth.uid()) || ' möchte „' || g.name || '“ beitreten.', '/groups/' || g.id);
  end if;
end;
$$;
revoke all on function public.request_group_join(uuid) from public, anon;
grant execute on function public.request_group_join(uuid) to authenticated;

create or replace function public.withdraw_group_join(p_group uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.group_join_requests r where r.group_id = p_group and r.user_id = (select auth.uid());
$$;
revoke all on function public.withdraw_group_join(uuid) from public, anon;
grant execute on function public.withdraw_group_join(uuid) to authenticated;

-- Offene Anfragen mit Decknamen, nur für die Gründer:in
create or replace function public.group_join_requests_of(p_group uuid)
returns table (user_id uuid, handle text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.user_id, p.handle, r.created_at
    from public.group_join_requests r
    join public.profiles p on p.id = r.user_id
   where r.group_id = p_group
     and exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = (select auth.uid()) and m.role = 'founder')
   order by r.created_at;
$$;
revoke all on function public.group_join_requests_of(uuid) from public, anon;
grant execute on function public.group_join_requests_of(uuid) to authenticated;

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
    if (select count(*) from public.group_members m where m.group_id = p_group) >= 13 then
      perform public.group_error('Die Gruppe ist voll. Mehr als 13 Mitglieder geht nicht.', 'group_full');
    end if;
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
revoke all on function public.answer_group_join(uuid, uuid, boolean) from public, anon;
grant execute on function public.answer_group_join(uuid, uuid, boolean) to authenticated;

-- 2. Stufe wechseln (nur Gründer:in) ------------------------------------------------------------------------------

create or replace function public.set_group_visibility(p_group uuid, p_visibility text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_visibility not in ('hidden', 'invite') then
    perform public.group_error('Unbekannte Stufe.', 'level_unknown');
  end if;
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid() and m.role = 'founder') then
    perform public.group_error('Die Stufe ändert nur die Gründer:in.', 'not_founder');
  end if;
  if p_visibility = 'hidden' then
    -- Konspirativ: offene Anfragen fallen weg, es gibt dort keine
    delete from public.group_join_requests r where r.group_id = p_group;
  end if;
  update public.groups g set visibility = p_visibility where g.id = p_group;
end;
$$;
revoke all on function public.set_group_visibility(uuid, text) from public, anon;
grant execute on function public.set_group_visibility(uuid, text) to authenticated;

-- 3. K5: Bezug nur zu Gruppen mit „Etwas exklusiver“ --------------------------------------------------------------

create or replace function public.team_cards_k5()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and new.group_id is not null
     and (tg_op = 'INSERT' or new.group_id is distinct from old.group_id)
     and not exists (select 1 from public.groups g where g.id = new.group_id and g.visibility = 'invite') then
    raise exception 'Eine Visitenkarte bezieht sich nur auf eine Gruppe mit „Etwas exklusiver“. Die Gründer:in stellt das in der Gruppe ein.'
      using errcode = 'P0001', hint = 'group_hidden';
  end if;
  return new;
end;
$$;
drop trigger if exists team_cards_k5 on public.team_cards;
create trigger team_cards_k5 before insert or update of group_id on public.team_cards
  for each row execute function public.team_cards_k5();

-- Karten zu einer konspirativen Gruppe sind nicht erreichbar (wie „gone“). Sonst wie in 20261202000300.
create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when c.user_id is not null and c.enabled
         and (c.group_id is null or exists (select 1 from public.groups g where g.id = c.group_id and g.visibility = 'invite'))
         and (c.showcase_id is null or (s.visibility = 'public' and public.showcase_online(s.id)))
      then jsonb_build_object('card', jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'showcase_slug', s.slug, 'card_key', c.card_key, 'name', c.name, 'role', c.role,
        'photo_path', c.photo_path, 'email', c.email, 'phone', c.phone, 'links', to_jsonb(c.links)))
    when s.id is not null and s.visibility = 'public' and public.showcase_online(s.id)
      then jsonb_build_object('moved_to', s.slug)
    else jsonb_build_object('gone', true)
  end
  from public.team_cards c
  left join public.showcases s on s.id = c.showcase_id
  where p_key ~ '^[0-9a-f]{16}$' and c.card_key = p_key;
$$;
