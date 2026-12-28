-- Prüft den Notaus (Migration 20261207000100_notaus, 2026-12-07). Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;
do $$
declare
  v_ok boolean;
begin
  -- Nichts abgeschaltet: jede Anfrage geht durch
  perform set_config('request.path', '/rpc/public_showcase', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform public.notaus_pruefen();

  -- Abgeschaltet: genau die Pfade der Funktion antworten mit PT503 und dem Namen
  update public.notaus set abgeschaltet = true, grund = 'Wir prüfen eine Lücke.' where key = 'schaufenster_oeffentlich';
  begin
    perform public.notaus_pruefen();
    raise exception 'FAIL: public_showcase trotz Notaus erreichbar';
  exception when sqlstate 'PT503' then
    if sqlerrm <> 'Öffentliche Schaufenster ist vorübergehend abgeschaltet. Wir prüfen eine Lücke.' then
      raise exception 'FAIL: falscher Satz: %', sqlerrm;
    end if;
  end;
  perform set_config('request.path', '/rpc/public_team_card', true);
  perform public.notaus_pruefen();
  if not public.notaus_aus('schaufenster_oeffentlich') or public.notaus_aus('karte_mail') or public.notaus_aus('gibt_es_nicht') then
    raise exception 'FAIL: notaus_aus liefert Falsches';
  end if;

  -- Notbremse Gäste: ohne Anmeldung alles zu außer Texten, angemeldet offen
  update public.notaus set abgeschaltet = false where key = 'schaufenster_oeffentlich';
  update public.notaus set abgeschaltet = true where key = 'gaeste';
  perform set_config('request.path', '/rpc/login_email_for_handle', true);
  v_ok := false;
  begin
    perform public.notaus_pruefen();
  exception when sqlstate 'PT503' then v_ok := true;
  end;
  if not v_ok then raise exception 'FAIL: Gäste trotz Notbremse durchgelassen'; end if;
  perform set_config('request.path', '/app_texts', true);
  perform public.notaus_pruefen();
  perform set_config('request.path', '/rpc/app_texts_stand', true);
  perform public.notaus_pruefen();
  perform set_config('request.path', '/rpc/login_email_for_handle', true);
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  perform public.notaus_pruefen();

  -- Kaputte Angaben sperren nie alles
  perform set_config('request.jwt.claims', 'kein json', true);
  perform public.notaus_pruefen();

  -- Rechte: lesen alle, umlegen nur Moderation, Prüfung für jede Rolle aufrufbar
  if not has_table_privilege('anon', 'public.notaus', 'select') or has_table_privilege('anon', 'public.notaus', 'update') then
    raise exception 'FAIL: Rechte auf notaus';
  end if;
  if not has_function_privilege('anon', 'public.notaus_pruefen()', 'execute')
     or not has_function_privilege('service_role', 'public.notaus_aus(text)', 'execute') then
    raise exception 'FAIL: Prüfung nicht für alle Rollen aufrufbar';
  end if;
  raise notice 'ok notaus';
end $$;
rollback;
