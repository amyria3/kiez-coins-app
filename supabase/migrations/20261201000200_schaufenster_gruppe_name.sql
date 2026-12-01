-- Gruppe und Schaufenster tragen einen Namen (Daria, 2026-12-01, Vorschlag „Schaufenster, Gruppe, Person“).
-- Die Gruppe eines Schaufensters ist sein Team und steht jetzt immer unter den Gruppen. Benennt die Gründer:in das
-- Schaufenster um, heißt die Gruppe mit, damit in der Gruppenliste derselbe Name steht wie am Schaufenster.
--
-- * Umbenannt wird die Gruppe, wenn sie beim Anlegen des Schaufensters entstanden ist (for_showcase) oder bis eben
--   genauso hieß wie das Schaufenster. Eine Gruppe mit eigenem Namen (z. B. Verein mit Schaufenster „… Nord“) behält ihn.
-- * Gruppennamen haben höchstens 40 Zeichen, Schaufensternamen 60: der Gruppenname wird gekürzt.
-- * Nachtrag: Schaufenster-Gruppen (for_showcase), deren Name schon auseinandergelaufen ist, bekommen den Namen ihres
--   Schaufensters.
-- Läuft auch mehrfach ohne Fehler.

create or replace function public.showcase_name_to_group()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    update public.groups g
       set name = left(btrim(new.name), 40)
     where g.id = new.group_id
       and (g.for_showcase or g.name = left(btrim(old.name), 40));
  end if;
  return null;
end;
$$;
revoke all on function public.showcase_name_to_group() from public, anon, authenticated;

drop trigger if exists showcase_name_to_group on public.showcases;
create trigger showcase_name_to_group after update of name on public.showcases
  for each row execute function public.showcase_name_to_group();

update public.groups g
   set name = left(btrim(s.name), 40)
  from public.showcases s
 where s.group_id = g.id
   and g.for_showcase
   and g.name <> left(btrim(s.name), 40);
