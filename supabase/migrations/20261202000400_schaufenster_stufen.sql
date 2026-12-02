-- Drei Stufen für das Schaufenster (Daria, 02.12.2026, Regel-Dokument „Modell: Gruppe, Schaufenster, Visitenkarte“,
-- https://claude.ai/artifact/QXKxLFGd895pM2iSosqAtu, S4, X2).
--
-- * „Demokratisch“ (visibility 'public'): alle sehen alles, in der App und im Web. Wie bisher „Für alle sichtbar“.
-- * „Etwas exklusiver“ ('invite'): auffindbar, Folgen auf Anfrage. Wie bisher „Auf Anfrage“.
-- * „Konspirativ“ ('hidden', neu): nicht auffindbar. Nur die Gruppe und Eingeladene (Code oder Link) sehen es, auch
--   Name und Logo. Anfragen gibt es nicht, nur Einladungen.
-- * Wechsel von „Demokratisch“ auf eine der beiden anderen Stufen (X2): Die bisherigen Follower:innen werden
--   mitgenommen (sie behalten den Zugang) oder nicht (sie folgen nicht mehr und können neu anfragen).
-- * Funktionen, die nur 'public' freigeben, behandeln 'hidden' schon richtig: keine Seite im Web, keine Karte des
--   Schaufensters, keine öffentlichen Posts.
--
-- Voraussetzung: 20261110001600, 20261201000600. Läuft auch ein zweites Mal ohne Fehler.

alter table public.showcases drop constraint if exists showcases_visibility_check;
alter table public.showcases add constraint showcases_visibility_check check (visibility in ('public', 'invite', 'hidden'));

-- 1. Konspirativ ist nicht auffindbar: Fremde lesen das Schaufenster nicht -----------------------------------------

drop policy if exists "Schaufenster lesen" on public.showcases;
create policy "Schaufenster lesen" on public.showcases for select to authenticated
  using (
    exists (select 1 from public.group_members m where m.group_id = showcases.group_id and m.user_id = (select auth.uid()))
    or (
      (select public.gruppen_feature('schaufenster', showcases.group_id))
      and (
        showcases.visibility <> 'hidden'
        or exists (
          select 1 from public.showcase_guests g
           where g.showcase_id = showcases.id and g.user_id = (select auth.uid()) and g.status = 'accepted'
        )
      )
    )
  );

-- Anfragen nur bei „Etwas exklusiver“; bei „Konspirativ“ kommt man nur per Einladung herein
drop policy if exists "Anfragen" on public.showcase_guests;
create policy "Anfragen" on public.showcase_guests for insert to authenticated
  with check (
    user_id = (select auth.uid()) and status = 'requested'
    and exists (select 1 from public.showcases s where s.id = showcase_guests.showcase_id and s.visibility = 'invite')
  );

-- Folgen bleibt wie bisher an can_see_showcase gebunden: Bei „Konspirativ“ folgt nur, wer eingeladen ist.

-- 2. Stufe wechseln (nur Gründer:in) ------------------------------------------------------------------------------

-- p_keep: beim Wechsel weg von „Demokratisch“ die bisherigen Follower:innen mitnehmen (true) oder nicht (false).
-- Bei anderen Wechseln ohne Bedeutung. Gibt die Zahl der betroffenen Follower:innen zurück.
create or replace function public.set_showcase_visibility(p_showcase uuid, p_visibility text, p_keep boolean default true)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_count integer := 0;
begin
  if p_visibility not in ('public', 'invite', 'hidden') then
    raise exception 'Unbekannte Stufe.' using errcode = 'P0001';
  end if;
  if not public.is_showcase_founder(p_showcase) then
    raise exception 'Die Stufe ändert nur die Gründer:in.' using errcode = 'P0001';
  end if;
  select s.visibility into v_old from public.showcases s where s.id = p_showcase for update;

  if v_old = 'public' and p_visibility <> 'public' then
    if coalesce(p_keep, true) then
      -- Mitnehmen: Wer folgt und nicht zur Gruppe gehört, bekommt Zugang wie nach einer angenommenen Anfrage
      insert into public.showcase_guests (showcase_id, user_id, status)
      select f.showcase_id, f.user_id, 'accepted'
        from public.showcase_follows f
        join public.showcases s on s.id = f.showcase_id
       where f.showcase_id = p_showcase
         and not exists (select 1 from public.group_members m where m.group_id = s.group_id and m.user_id = f.user_id)
      on conflict (showcase_id, user_id) do update set status = 'accepted';
      get diagnostics v_count = row_count;
    else
      -- Nicht mitnehmen: Sie folgen nicht mehr und können neu anfragen (bei „Konspirativ“ nur per Einladung)
      delete from public.showcase_follows f
       using public.showcases s
       where s.id = f.showcase_id and f.showcase_id = p_showcase
         and not exists (select 1 from public.group_members m where m.group_id = s.group_id and m.user_id = f.user_id);
      get diagnostics v_count = row_count;
    end if;
  end if;

  -- Konspirativ: offene Anfragen fallen weg, es gibt dort keine
  if p_visibility = 'hidden' then
    delete from public.showcase_guests g where g.showcase_id = p_showcase and g.status = 'requested';
  end if;

  update public.showcases s set visibility = p_visibility where s.id = p_showcase;
  return v_count;
end;
$$;
revoke all on function public.set_showcase_visibility(uuid, text, boolean) from public, anon;
grant execute on function public.set_showcase_visibility(uuid, text, boolean) to authenticated;

-- Für die Frage beim Wechsel: Wie viele folgen, ohne zur Gruppe zu gehören? Nur die Gründer:in.
create or replace function public.showcase_outside_followers(p_showcase uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select case when public.is_showcase_founder(p_showcase) then (
    select count(*)::integer from public.showcase_follows f join public.showcases s on s.id = f.showcase_id
     where f.showcase_id = p_showcase
       and not exists (select 1 from public.group_members m where m.group_id = s.group_id and m.user_id = f.user_id)
  ) end;
$$;
revoke all on function public.showcase_outside_followers(uuid) from public, anon;
grant execute on function public.showcase_outside_followers(uuid) to authenticated;
