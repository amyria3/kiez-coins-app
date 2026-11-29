-- Schaufenster ohne Team nicht als Gruppe zeigen (Daria, 2026-11-29: Gruppenliste zeigte „Maria Arkadieff“).
-- Wer ein Schaufenster anlegt, bekommt intern eine Gruppe mit dessen Namen: Sie hält das Team, das mitposten darf.
-- Solange die Person darin allein ist, ist das keine Gruppe, sondern nur ihr Schaufenster. Erst wenn jemand dem Team
-- beitritt, wird sie eine Gruppe wie jede andere, in der das Team auch untereinander postet (Daria, 2026-11-29).
--
-- * groups.for_showcase markiert Gruppen, die beim Anlegen eines Schaufensters entstanden sind. Gruppen, die über
--   ihre Einstellungen ein Schaufenster dazubekommen, bleiben unmarkiert.
-- * Nachtrag: Gruppen, deren Schaufenster in der ersten Minute nach ihnen entstanden ist (alle fünf am 2026-11-29).
-- * create_showcase_group(p_name) legt eine solche Gruppe an, ohne die Grenze von 10 Gruppen zu prüfen.
-- * check_group_slot zählt Schaufenster-Gruppen, in denen man allein ist, nicht mit.
-- Läuft auch mehrfach ohne Fehler.

alter table public.groups add column if not exists for_showcase boolean not null default false;

update public.groups g
   set for_showcase = true
  from public.showcases s
 where s.group_id = g.id
   and not g.for_showcase
   and s.created_at >= g.created_at
   and s.created_at < g.created_at + interval '1 minute';

-- Gruppen, die zählen: alle, außer Schaufenster-Gruppen, in denen nur die Person selbst ist
create or replace function public.check_group_slot()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.handle is not null and p.banned_at is null
  ) then
    perform public.group_error('Leg zuerst Deinen Decknamen fest.', 'handle_required');
  end if;
  if (
    select count(*)
      from public.group_members m
      join public.groups g on g.id = m.group_id
     where m.user_id = auth.uid()
       and not (
         g.for_showcase
         and not exists (select 1 from public.group_members o where o.group_id = g.id and o.user_id <> auth.uid())
       )
  ) >= 10 then
    perform public.group_error('Du bist schon in 10 Gruppen. Mehr geht nicht.', 'too_many_groups');
  end if;
end;
$$;

-- Gruppe für ein neues Schaufenster. Wie create_group, aber markiert und ohne Grenze von 10 Gruppen.
create or replace function public.create_showcase_group(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if nullif(btrim(p_name), '') is null or char_length(btrim(p_name)) > 40 then
    perform public.group_error('Gib der Gruppe einen Namen mit höchstens 40 Zeichen.', 'name_invalid');
  end if;
  if not exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.handle is not null and p.banned_at is null
  ) then
    perform public.group_error('Leg zuerst Deinen Decknamen fest.', 'handle_required');
  end if;
  loop
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from public.groups g where g.invite_code = v_code);
  end loop;
  insert into public.groups (name, founder_id, invite_code, for_showcase)
  values (btrim(p_name), auth.uid(), v_code, true)
  returning id into v_id;
  insert into public.group_members (group_id, user_id, role) values (v_id, auth.uid(), 'founder');
  return v_id;
end;
$$;

revoke execute on function public.create_showcase_group(text) from public, anon;
grant execute on function public.create_showcase_group(text) to authenticated;
