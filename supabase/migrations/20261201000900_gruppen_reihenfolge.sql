-- Eigene Reihenfolge der Gruppen (Daria, 2026-12-01: „Also want to be able to re-order them“)
--
-- * Die Reihenfolge gehört der Person, nicht der Gruppe: Jede:r sortiert die eigenen Gruppen für sich.
-- * Eigene Tabelle statt Spalte in group_members, weil alle Mitglieder einer Gruppe deren Zeilen in group_members
--   lesen dürfen. Die Reihenfolge sieht nur die Person selbst.
-- * Gruppen ohne Eintrag (neu gegründet oder beigetreten) stehen hinter den sortierten, nach Gründungsdatum.
-- * Verlässt jemand eine Gruppe, fällt der Eintrag mit der Mitgliedschaft weg.
-- Läuft auch mehrfach ohne Fehler.

create table if not exists public.group_order (
  user_id uuid not null,
  group_id uuid not null,
  position integer not null check (position >= 0),
  primary key (user_id, group_id),
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);
create index if not exists group_order_group_idx on public.group_order (group_id, user_id);

alter table public.group_order enable row level security;
-- Schreiben nur über set_group_order
revoke insert, update, delete on public.group_order from authenticated, anon;

drop policy if exists "Eigene Reihenfolge lesen" on public.group_order;
create policy "Eigene Reihenfolge lesen" on public.group_order for select to authenticated
  using (user_id = (select auth.uid()));

-- Neue Reihenfolge: die ids der eigenen Gruppen von oben nach unten. Gruppen, in denen die Person nicht ist, fallen weg.
create or replace function public.set_group_order(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet.';
  end if;
  delete from public.group_order where user_id = auth.uid();
  insert into public.group_order (user_id, group_id, position)
  select auth.uid(), x.id, (x.n - 1)::integer
  from unnest(p_ids) with ordinality as x(id, n)
  where exists (select 1 from public.group_members m where m.group_id = x.id and m.user_id = auth.uid())
  on conflict (user_id, group_id) do nothing;
end;
$$;

revoke execute on function public.set_group_order(uuid[]) from public, anon;
grant execute on function public.set_group_order(uuid[]) to authenticated;
