-- Grenze für Mitteilungen in gemeinsamen Kalendern wieder da (2026-12-30). Migration 20261228003000_kalender_schutz
-- hatte sie eingeführt: dieselbe Mitteilung von Mitglied zu Mitglied höchstens einmal in der Stunde, alle zusammen
-- höchstens 20 am Tag. Migration 20261230003000_kalender_mitteilungen hat `group_push` neu geschrieben (eigener
-- Schalter `push_shared_calendars`) und dabei die Grenze verloren; Test supabase/tests/kalender_schutz.sql war rot.
-- Rein ergänzend: dieselbe Signatur, beide Regeln zusammen, sonst unverändert.
create or replace function public.group_push(p_user uuid, p_group uuid, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_actor uuid := auth.uid();
  v_same boolean;
  v_day boolean;
begin
  if v_actor is not null then
    -- Beide zählen, damit auch abgewiesene Versuche die Tagesgrenze füllen
    v_same := private.aufruf_zaehlen('kalender_push:' || v_actor || ':' || p_user || ':' || md5(coalesce(p_title, '') || coalesce(p_url, '')), 1, 3600);
    v_day := private.aufruf_zaehlen('kalender_push:' || v_actor || ':' || p_user, 20, 86400);
    if not (v_same and v_day) then return; end if;
  end if;
  -- Eingetragen, geändert, abgesagt: eigener Schalter neben dem Schalter je Kalender
  if coalesce((select pr.notify and pr.shown from public.group_calendar_prefs pr where pr.group_id = p_group and pr.user_id = p_user), true)
     and coalesce((select s.push_shared_calendars from public.profile_settings s where s.user_id = p_user), true) then
    perform public.queue_push(p_user, 'reminders', p_title, p_body, p_url);
  end if;
end;
$$;
revoke execute on function public.group_push(uuid, uuid, text, text, text) from public, anon, authenticated;
