-- Einladung zeigen, bevor jemand angemeldet ist (Daria, 02.12.2026: „Wenn ich mit solchen Links komme, braucht es
-- eine Meldung vom System … Du wurdest zur Gruppe … eingeladen“).
--
-- Wer einen Einladungslink (app.kiezcoins.de/groups/join?code=…) öffnet, sieht auf der Startseite den Namen der
-- Gruppe, bevor er sich anmeldet. Das gilt auch für konspirative Gruppen: Der Code ist der Schlüssel zur Gruppe.
-- Wer ihn hat, kann ohne Anfrage beitreten und sieht danach alles. Der Name verrät ihm also nichts, was er nicht
-- ohnehin bekommt. Ohne Code ist nichts zu erfahren: Die Funktion sucht nur nach dem vollständigen Code und gibt
-- nur Name und „voll“ zurück, kein Motto, keine Mitglieder.
--
-- Antwort: null, wenn es den Code nicht gibt (auch: Gruppe gelöscht). Sonst {name, full, member}.
-- Läuft auch ein zweites Mal ohne Fehler.

create or replace function public.group_invite_preview(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', g.name,
    'full', (select count(*) from public.group_members m where m.group_id = g.id) >= 13,
    'member', exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()))
  )
  from public.groups g
  where g.invite_code = upper(btrim(p_code));
$$;
revoke all on function public.group_invite_preview(text) from public;
grant execute on function public.group_invite_preview(text) to anon, authenticated;
