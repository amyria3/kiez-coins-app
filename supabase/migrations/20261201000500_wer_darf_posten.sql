-- „Wer darf posten?“ in drei Stufen (Daria, 2026-12-01): Nur ich, Team, Alle in der Gruppe.
-- * showcases.posters: 'founder' (nur die Gründer:in), 'team' (Gründer:in und Mitglieder mit „darf posten“, wie bisher),
--   'group' (jedes Mitglied der Gruppe). Gäste und Folgende posten nie.
-- * can_post_showcase richtet sich danach. Alles, was daran hängt (Posts, Termine, Gästeanfragen, Einladungscode),
--   folgt damit derselben Stufe.
-- * Ändern nur über set_showcase_posters (Gründer:in). Lesen dürfen alle, die das Schaufenster lesen.
-- Läuft auch mehrfach ohne Fehler.

alter table public.showcases add column if not exists posters text not null default 'team';
alter table public.showcases drop constraint if exists showcases_posters_check;
alter table public.showcases add constraint showcases_posters_check check (posters in ('founder', 'team', 'group'));
grant select (posters) on public.showcases to authenticated;

create or replace function public.can_post_showcase(p_showcase uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.showcases s join public.group_members m on m.group_id = s.group_id
     where s.id = p_showcase and m.user_id = (select auth.uid())
       and (m.role = 'founder' or s.posters = 'group' or (s.posters = 'team' and m.can_post_showcase))
  );
$$;

create or replace function public.set_showcase_posters(p_showcase uuid, p_posters text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_posters not in ('founder', 'team', 'group') then
    raise exception 'Unbekannte Stufe.' using errcode = 'P0001';
  end if;
  update public.showcases s set posters = p_posters
   where s.id = p_showcase
     and exists (select 1 from public.groups g where g.id = s.group_id and g.founder_id = auth.uid());
  if not found then
    raise exception 'Nur die Gründer:in legt fest, wer posten darf.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.set_showcase_posters(uuid, text) from public, anon;
grant execute on function public.set_showcase_posters(uuid, text) to authenticated;
