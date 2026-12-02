-- Beitrittsanfrage an eine Gruppe, die konspirativ ist oder die es nicht mehr gibt (Daria, 02.12.2026):
-- „Diese Gruppe existiert nicht mehr oder aber sie ist inzwischen privat. Möchtest Du eine Beitrittsanfrage senden,
-- wenn diese Gruppe existiert?“ Wer in der App angemeldet ist, sendet mit „Ja“ gleich (bestätigt 02.12.2026).
--
-- Die Anfrage verrät nie, ob es die Gruppe gibt: Die Funktion antwortet immer gleich. Gibt es die Gruppe, landet die
-- Anfrage bei der Gründer:in wie bei „Etwas exklusiver“ (group_join_requests, Annehmen oder Ablehnen).
-- Anfragen per Mail ohne Konto (Web) folgen in einem eigenen Schritt.
--
-- Voraussetzung: 20261202000600. Läuft auch ein zweites Mal ohne Fehler.

create or replace function public.request_group_join_blind(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
begin
  if auth.uid() is null then return; end if;
  select * into g from public.groups where id = p_group;
  if g.id is null or exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid()) then
    return;
  end if;
  insert into public.group_join_requests (group_id, user_id) values (p_group, auth.uid()) on conflict do nothing;
  if found then
    perform public.queue_push(g.founder_id, 'friends', 'Anfrage zum Beitritt',
      public.push_name(auth.uid()) || ' möchte „' || g.name || '“ beitreten.', '/groups/' || g.id);
  end if;
end;
$$;
revoke all on function public.request_group_join_blind(uuid) from public, anon;
grant execute on function public.request_group_join_blind(uuid) to authenticated;

-- Konspirative Gruppen bekommen jetzt auch Anfragen: Der Wechsel auf „Konspirativ“ löscht sie nicht mehr.
create or replace function public.set_group_visibility(p_group uuid, p_visibility text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_visibility not in ('hidden', 'invite') then
    perform public.group_error('Unbekannte Stufe.', 'level_unknown');
  end if;
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid() and m.role = 'founder') then
    perform public.group_error('Die Stufe ändert nur die Gründer:in.', 'not_founder');
  end if;
  update public.groups g set visibility = p_visibility where g.id = p_group;
end;
$$;
