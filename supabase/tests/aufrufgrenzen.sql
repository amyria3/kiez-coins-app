-- Prüft die Aufrufgrenzen (Migration 20261228001000_aufrufgrenzen, 2026-12-28). Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;
do $$
declare
  v text;
  i integer;
begin
  -- Grenze 3 je Fenster: drei gehen durch, der vierte nicht, ein anderes Merkmal schon
  for i in 1..3 loop
    v := public.aufruf_pruefen('[{"k":"test:a","n":3,"s":600},{"k":"test:alle","n":100,"s":3600}]');
    if v <> 'ok' then raise exception 'FAIL: Aufruf % abgelehnt: %', i, v; end if;
  end loop;
  v := public.aufruf_pruefen('[{"k":"test:a","n":3,"s":600},{"k":"test:alle","n":100,"s":3600}]');
  if v <> 'grenze test' then raise exception 'FAIL: vierter Aufruf: %', v; end if;
  if public.aufruf_pruefen('[{"k":"test:b","n":3,"s":600},{"k":"test:alle","n":100,"s":3600}]') <> 'ok' then
    raise exception 'FAIL: anderes Merkmal gesperrt';
  end if;
  -- Notbremse für alle nennt sich im Ergebnis
  if public.aufruf_pruefen('[{"k":"test:c","n":3,"s":600},{"k":"test:alle","n":5,"s":3600}]') <> 'grenze test (alle)' then
    raise exception 'FAIL: Notbremse für alle';
  end if;

  -- Anschluss: x-forwarded-for vorne zählt nicht, cf-connecting-ip schon
  perform set_config('request.headers', '{"x-forwarded-for":"1.1.1.1, 9.9.9.9, 10.0.0.5"}', true);
  if private.anschluss() <> encode(sha256(convert_to('kiezcoins-anschluss:9.9.9.9', 'UTF8')), 'hex') then
    raise exception 'FAIL: letzter öffentlicher Eintrag nicht genommen';
  end if;
  perform set_config('request.headers', '{"x-forwarded-for":"1.1.1.1","cf-connecting-ip":"8.8.8.8"}', true);
  if private.anschluss() <> encode(sha256(convert_to('kiezcoins-anschluss:8.8.8.8', 'UTF8')), 'hex') then
    raise exception 'FAIL: cf-connecting-ip nicht genommen';
  end if;

  -- Einladungscodes: 6 verschiedene je Anschluss, wechselndes x-forwarded-for hilft nicht mehr
  for i in 1..6 loop
    perform set_config('request.headers', format('{"x-forwarded-for":"10.9.%s.1, 7.7.7.7"}', i), true);
    if not private.invite_code_allowed('CODE' || i) then raise exception 'FAIL: Code % abgelehnt', i; end if;
  end loop;
  perform set_config('request.headers', '{"x-forwarded-for":"10.9.99.1, 7.7.7.7"}', true);
  if private.invite_code_allowed('CODE7') then raise exception 'FAIL: siebter Code durchgegangen'; end if;

  -- Deckname: 30 je 10 Minuten, danach null
  perform set_config('request.headers', '{"cf-connecting-ip":"6.6.6.6"}', true);
  for i in 1..30 loop perform public.login_email_for_handle('gibtsnicht'); end loop;
  if not exists (select 1 from private.aufruf_zaehler where schluessel like 'deckname_anmelden:%' and anzahl = 30) then
    raise exception 'FAIL: Deckname nicht gezählt';
  end if;
  -- Über der Grenze ein Fehler mit hint rate_limit, nicht null (Migration 20261228002000)
  begin
    perform public.login_email_for_handle('gibtsnicht');
    raise exception 'FAIL: Deckname über der Grenze ohne Fehler';
  exception when sqlstate '54000' then
    null;
  end;

  -- Ohne Anfrage (SQL-Editor) zählt nichts
  perform set_config('request.headers', '', true);
  if not private.grenze_anschluss('test_ohne', 1, 60) or not private.grenze_anschluss('test_ohne', 1, 60) then
    raise exception 'FAIL: ohne Anfrage gesperrt';
  end if;

  -- Nur der Server darf zählen und den Schlüssel lesen
  if has_function_privilege('anon', 'public.aufruf_pruefen(jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.intern_schluessel()', 'execute')
     or has_function_privilege('anon', 'private.intern_kopf()', 'execute') then
    raise exception 'FAIL: Rechte zu weit';
  end if;
  if length(public.intern_schluessel()) < 32 then raise exception 'FAIL: Schlüssel fehlt'; end if;
  if position('private.intern_kopf()' in pg_get_functiondef('public.queue_push(uuid,text,text,text,text)'::regprocedure)) = 0 then
    raise exception 'FAIL: queue_push ohne Schlüssel';
  end if;
  raise notice 'ok aufrufgrenzen';
end;
$$;
rollback;
