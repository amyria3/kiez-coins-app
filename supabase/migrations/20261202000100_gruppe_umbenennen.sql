-- Gruppe umbenennen (Daria, 2026-12-02: „Can I please change the name“). Nur die Initiator:in, höchstens 40 Zeichen,
-- wie beim Anlegen (create_group). Gehört zur Gruppe ein Schaufenster, das bisher mit ihr den Namen teilt
-- (for_showcase oder gleicher Name, siehe showcase_name_to_group in 20261201000200), heißt das Schaufenster mit,
-- damit Gruppe und Schaufenster weiter denselben Namen tragen.
-- Läuft auch mehrfach ohne Fehler.

create or replace function public.set_group_name(p_group_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
  v_new text := btrim(coalesce(p_name, ''));
begin
  if not exists (
    select 1 from public.group_members m
     where m.group_id = p_group_id and m.user_id = auth.uid() and m.role = 'founder'
  ) then
    perform public.group_error('Nur die Initiator:in kann den Namen ändern.', 'not_founder');
  end if;
  if v_new = '' or char_length(v_new) > 40 then
    perform public.group_error('Gib der Gruppe einen Namen mit höchstens 40 Zeichen.', 'name_invalid');
  end if;

  select g.name into v_old from public.groups g where g.id = p_group_id;
  if v_old is not distinct from v_new then
    return;
  end if;

  update public.showcases s
     set name = v_new
    from public.groups g
   where s.group_id = g.id
     and g.id = p_group_id
     and (g.for_showcase or left(btrim(s.name), 40) = v_old);

  update public.groups set name = v_new where id = p_group_id;
end;
$$;

revoke execute on function public.set_group_name(uuid, text) from public, anon;
grant execute on function public.set_group_name(uuid, text) to authenticated;
