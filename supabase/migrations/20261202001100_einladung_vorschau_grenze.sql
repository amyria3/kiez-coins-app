-- Einladungsvorschau nimmt die Grenze aus group_max_members() statt der alten 13 (02.12.2026, nach #838).
-- Voraussetzung: 20261202000900 und 20261202001000. Läuft auch ein zweites Mal ohne Fehler.

create or replace function public.group_invite_preview(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', g.name,
    'full', (select count(*) from public.group_members m where m.group_id = g.id) >= public.group_max_members(),
    'member', exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()))
  )
  from public.groups g
  where g.invite_code = upper(btrim(p_code));
$$;
revoke all on function public.group_invite_preview(text) from public;
grant execute on function public.group_invite_preview(text) to anon, authenticated;
