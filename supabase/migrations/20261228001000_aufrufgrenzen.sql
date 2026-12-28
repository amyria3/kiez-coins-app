-- Aufrufgrenzen für Edge Functions und öffentliche Datenbankfunktionen (Maria Arkadieff, 2026-12-28: „Das müssen wir
-- begrenzen. Nicht nur an dieser Stelle. Unbegrenzte Aufrufe sind immer ein Risiko.“). Entscheidung, Merkmale und
-- Zahlen: Documentation, kiez-coins/cra/notaus-und-rollen.md, Abschnitt „Aufrufgrenzen“.
--
-- 1. Zähler `private.aufruf_zaehler` und `public.aufruf_pruefen(regeln)`: ein Aufruf je Anfrage zählt bei allen Regeln
--    (Merkmal, Grenze, Fenster in Sekunden) und sagt, ob sie durchgeht. Nur für den Server (service_role), die Edge
--    Functions rufen sie über ../functions/_shared/grenze.ts auf.
-- 2. `private.anschluss()`: Internetanschluss einer Anfrage über die Datenbank-Schnittstelle. Bisher galt der erste
--    Eintrag von x-forwarded-for. Den gibt die Anfrage selbst vor (geprüft 28.12.2026: acht Einladungscodes mit
--    wechselndem x-forwarded-for gingen alle durch, die Grenze von 6 je Stunde griff nicht). Jetzt zuerst die Kopfzeilen,
--    die Cloudflare und Supabase selbst setzen, sonst der letzte öffentliche Eintrag von x-forwarded-for.
-- 3. Grenzen je Anschluss für die öffentlichen Funktionen, die ohne Anmeldung schreiben oder nachschlagen:
--    group_invite_preview/join_group (über invite_code_allowed), faq_frage_einreichen, play_tester_eintragen,
--    seite_zaehlen, shared_post (nur das Zählen), login_email_for_handle. Die bisherigen Grenzen für alle bleiben.
-- 4. Schlüssel für Aufträge der Datenbank selbst: Supabase Vault `interner_aufruf`. Die Datenbank schickt ihn in der
--    Kopfzeile x-kiez-intern an push, weiterposten (geplante Posts), kalender (Abgleich), meta-anmeldung (Verlängern)
--    und fotos-aufraeumen (nächtlicher Lauf). Die Functions holen ihn über `public.intern_schluessel()` (nur
--    service_role) und lehnen ohne ihn ab.
--
-- Reihenfolge: erst diese Migration, dann die Functions ausrollen. Vorher eingespielte Functions laufen ohne Schlüssel
-- weiter wie bisher; die Kopfzeile stört alte Functions nicht. Läuft auch mehrfach ohne Fehler.

create schema if not exists private;

-- 1. Zähler ------------------------------------------------------------------------------------------------------------

-- Ohne Protokoll (unlogged): schnell, und nach einem Absturz fangen die Zähler eben bei null an
create unlogged table if not exists private.aufruf_zaehler (
  schluessel text not null,
  fenster timestamptz not null,
  anzahl integer not null default 0,
  primary key (schluessel, fenster)
);
create index if not exists aufruf_zaehler_fenster on private.aufruf_zaehler (fenster);
revoke all on table private.aufruf_zaehler from public, anon, authenticated;

/** Zählt einmal für ein Merkmal und sagt, ob die Grenze noch hält. Fenster fest (z. B. 10:00 bis 10:10). */
create or replace function private.aufruf_zaehlen(p_schluessel text, p_grenze integer, p_sekunden integer)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_fenster timestamptz := to_timestamp(floor(extract(epoch from now()) / p_sekunden) * p_sekunden);
  v_anzahl integer;
begin
  insert into private.aufruf_zaehler as z (schluessel, fenster, anzahl)
  values (left(p_schluessel, 200), v_fenster, 1)
  on conflict (schluessel, fenster) do update set anzahl = z.anzahl + 1
  returning z.anzahl into v_anzahl;
  -- Ab und zu aufräumen: Fenster sind höchstens einen Tag lang
  if random() < 0.005 then
    delete from private.aufruf_zaehler where fenster < now() - interval '2 days';
  end if;
  return v_anzahl <= p_grenze;
end;
$$;
revoke all on function private.aufruf_zaehlen(text, integer, integer) from public, anon, authenticated;

/**
 * Für die Edge Functions: p_regeln = [{"k": Merkmal, "n": Grenze, "s": Fenster in Sekunden}, …], höchstens 5.
 * Antwort 'ok' oder 'grenze <Bereich>' (ohne Konto oder Fingerabdruck, damit das Log nichts Persönliches enthält).
 */
create or replace function public.aufruf_pruefen(p_regeln jsonb)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  r jsonb;
  v_k text;
  v_n integer;
  v_s integer;
  v_ok boolean := true;
  v_grund text;
begin
  if jsonb_typeof(p_regeln) <> 'array' or jsonb_array_length(p_regeln) > 5 then
    raise exception 'regeln' using errcode = '22023';
  end if;
  for r in select * from jsonb_array_elements(p_regeln) loop
    v_k := r ->> 'k';
    v_n := (r ->> 'n')::integer;
    v_s := (r ->> 's')::integer;
    if v_k is null or v_n is null or v_n < 1 or v_s is null or v_s < 1 or v_s > 86400 then
      raise exception 'regel' using errcode = '22023';
    end if;
    -- Alle Regeln zählen, auch wenn eine schon voll ist: Wer an der Grenze weiterklopft, bleibt an der Grenze
    if not private.aufruf_zaehlen(v_k, v_n, v_s) and v_ok then
      v_ok := false;
      v_grund := split_part(v_k, ':', 1) || case when v_k like '%:alle' then ' (alle)' else '' end;
    end if;
  end loop;
  return case when v_ok then 'ok' else 'grenze ' || v_grund end;
end;
$$;
comment on function public.aufruf_pruefen(jsonb) is
  'Aufrufgrenzen der Edge Functions (Migration 20261228001000): zählt je Regel {k, n, s} und gibt ok oder grenze zurück. Nur service_role.';
revoke all on function public.aufruf_pruefen(jsonb) from public, anon, authenticated;
grant execute on function public.aufruf_pruefen(jsonb) to service_role;

-- 2. Anschluss bei Anfragen über die Datenbank-Schnittstelle -----------------------------------------------------------

/**
 * Fingerabdruck des Internetanschlusses (SHA-256, die Adresse selbst wird nirgends gespeichert), null ohne Anfrage
 * (SQL-Editor, pg_cron). Zuerst cf-connecting-ip und x-real-ip, die Cloudflare und Supabase setzen. Fehlen beide,
 * der letzte Eintrag von x-forwarded-for, der keine private Adresse ist: Den hat der erste Rechner auf unserer Seite
 * angehängt, die Einträge davor kann die Anfrage selbst mitschicken.
 */
create or replace function private.anschluss()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_kopf json := nullif(current_setting('request.headers', true), '')::json;
  v_ip text;
  v_teil text;
  v_adr inet;
begin
  if v_kopf is null then
    return null;
  end if;
  v_ip := nullif(btrim(coalesce(v_kopf ->> 'cf-connecting-ip', v_kopf ->> 'x-real-ip', '')), '');
  if v_ip is null then
    foreach v_teil in array array(select btrim(t) from unnest(string_to_array(coalesce(v_kopf ->> 'x-forwarded-for', ''), ',')) with ordinality as u(t, i) order by i desc) loop
      begin
        v_adr := v_teil::inet;
      exception when others then
        continue;
      end;
      if not (v_adr << '10.0.0.0/8'::inet or v_adr << '172.16.0.0/12'::inet or v_adr << '192.168.0.0/16'::inet
              or v_adr << '127.0.0.0/8'::inet or v_adr << '100.64.0.0/10'::inet or v_adr << 'fc00::/7'::inet
              or v_adr = '::1'::inet) then
        v_ip := host(v_adr);
        exit;
      end if;
    end loop;
  end if;
  return encode(sha256(convert_to('kiezcoins-anschluss:' || coalesce(v_ip, 'unbekannt'), 'UTF8')), 'hex');
end;
$$;
revoke all on function private.anschluss() from public, anon, authenticated;

/** Grenze je Anschluss für öffentliche Datenbankfunktionen. Ohne Anfrage (SQL-Editor, Aufträge): immer ja. */
create or replace function private.grenze_anschluss(p_bereich text, p_grenze integer, p_sekunden integer)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_anschluss text := private.anschluss();
begin
  if v_anschluss is null then
    return true;
  end if;
  return private.aufruf_zaehlen(p_bereich || ':' || v_anschluss, p_grenze, p_sekunden);
end;
$$;
revoke all on function private.grenze_anschluss(text, integer, integer) from public, anon, authenticated;

-- 3. Öffentliche Funktionen --------------------------------------------------------------------------------------------

-- Einladungscodes (Daria, 2026-12-09: 6 verschiedene Codes je Stunde und Anschluss): gleich, nur mit dem echten Anschluss
create or replace function private.invite_code_allowed(p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := private.anschluss();
  v_hash text := md5(upper(btrim(coalesce(p_code, ''))));
begin
  -- Ohne Anfrage (SQL-Editor, Aufrufe aus der Datenbank selbst) gibt es keinen Anschluss zu zählen
  if v_ip is null then
    return true;
  end if;
  -- Gleichzeitige Anfragen desselben Anschlusses nacheinander, damit sie die Grenze nicht überholen
  perform pg_advisory_xact_lock(hashtext('invite_code_attempts:' || v_ip));
  delete from private.invite_code_attempts a where a.tried_at < now() - interval '1 hour';
  if exists (select 1 from private.invite_code_attempts a where a.ip = v_ip and a.code_hash = v_hash) then
    return true;
  end if;
  if (select count(distinct a.code_hash) from private.invite_code_attempts a where a.ip = v_ip)
      >= public.invite_codes_per_hour() then
    return false;
  end if;
  insert into private.invite_code_attempts (ip, code_hash) values (v_ip, v_hash);
  return true;
end;
$$;

-- Frage an die FAQ: 5 je Stunde und Anschluss, weiter höchstens 60 je Stunde für alle
create or replace function public.faq_frage_einreichen(p_frage text, p_email text default null, p_sprache text default 'de')
returns text language plpgsql security definer set search_path = 'public' as $$
declare
  v_frage text := btrim(coalesce(p_frage, ''));
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if length(v_frage) < 5 then
    raise exception 'zu_kurz' using errcode = '22023';
  end if;
  if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$') then
    raise exception 'ungueltig' using errcode = '22023';
  end if;
  if not private.grenze_anschluss('faq_frage', 5, 3600)
     or (select count(*) from public.faq_fragen where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'zu_viele' using errcode = '54000';
  end if;
  insert into public.faq_fragen (frage, email, sprache)
  values (left(v_frage, 1000), v_email, case when p_sprache = 'en' then 'en' else 'de' end);
  return 'neu';
end;
$$;

-- Testen bei Google Play: 5 je Stunde und Anschluss, weiter höchstens 100 je Stunde für alle
create or replace function public.play_tester_eintragen(p_email text, p_sprache text default 'de')
returns text language plpgsql security definer set search_path = 'public' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then
    raise exception 'ungueltig' using errcode = '22023';
  end if;
  if not private.grenze_anschluss('play_tester', 5, 3600) then
    raise exception 'zu_viele' using errcode = '54000';
  end if;
  if exists (select 1 from public.play_testers where lower(email) = v_email) then
    return 'schon_da';
  end if;
  if (select count(*) from public.play_testers where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'zu_viele' using errcode = '54000';
  end if;
  insert into public.play_testers (email, sprache)
  values (v_email, case when p_sprache = 'en' then 'en' else 'de' end)
  on conflict do nothing;
  return 'neu';
end;
$$;

-- Zählung auf kiezcoins.de: 300 je 10 Minuten und Anschluss (ein Besuch zählt Aufruf, Abschnitte und Klicks), weiter
-- höchstens 100.000 am Tag für alle. Darüber wird still nicht gezählt, die Seite merkt nichts.
create or replace function public.seite_zaehlen(p_seite text, p_ziel text, p_eigen boolean default false)
returns void language plpgsql security definer set search_path = 'public' as $$
begin
  if p_seite is null or p_ziel is null
     or p_seite !~ '^/(de|en)/[a-z-]{2,40}$'
     or p_ziel !~ '^(aufruf|(abschnitt|klick):[a-z0-9-]{1,40})$' then
    return;
  end if;
  if not private.grenze_anschluss('seite_zaehlen', 300, 600) then
    return;
  end if;
  if (select coalesce(sum(anzahl), 0) from public.seiten_zaehlung where tag = current_date) >= 100000 then
    return;
  end if;
  insert into public.seiten_zaehlung (tag, seite, ziel, eigen, anzahl)
  values (current_date, p_seite, p_ziel, coalesce(p_eigen, false), 1)
  on conflict (tag, seite, ziel, eigen) do update set anzahl = public.seiten_zaehlung.anzahl + 1;
end;
$$;

-- Geteilter Post: Anzeigen ohne Grenze, gezählt wird ein Besuch nur bis 60 je 10 Minuten und Anschluss
create or replace function public.shared_post(p_challenge_id uuid, p_count boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  v_handle text;
begin
  select * into c from public.challenges where id = p_challenge_id;
  if c.id is null or not public.can_have_share_page(c)
     or not exists (select 1 from public.challenge_shares s where s.challenge_id = c.id and s.user_id = c.author_id) then
    return null;
  end if;
  select p.handle into v_handle from public.profiles p where p.id = c.author_id;
  if p_count and private.grenze_anschluss('shared_post', 60, 600) then
    insert into public.share_visits (challenge_id) values (c.id);
  end if;
  return jsonb_build_object(
    'id', c.id,
    'type', c.type,
    'title', c.title,
    'body', c.body,
    'kiez', c.kiez,
    'handle', v_handle,
    'image_path', c.image_path,
    'image_before_path', c.image_before_path,
    'image_after_path', c.image_after_path,
    'created_at', c.created_at
  );
end;
$$;

-- Anmelden mit Deckname: 30 Nachfragen je 10 Minuten und Anschluss, sonst ließen sich Decknamen beliebig durchprobieren.
-- Darüber kommt null wie bei einem unbekannten Decknamen. Jetzt volatile, weil die Grenze zählt.
create or replace function public.login_email_for_handle(p_handle text)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.grenze_anschluss('deckname_anmelden', 30, 600) then
    return null;
  end if;
  return (
    select u.email
    from public.profiles p
    join auth.users u on u.id = p.id
    where lower(btrim(p.handle)) = lower(btrim(p_handle))
      and u.email like '%@ohne-mail.kiezcoins.de'
    limit 1
  );
end;
$$;

-- 4. Schlüssel für Aufträge der Datenbank selbst -----------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'interner_aufruf') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'interner_aufruf',
      'Schlüssel für Aufrufe der Datenbank an Edge Functions (Kopfzeile x-kiez-intern), Migration 20261228001000'
    );
  end if;
end;
$$;

/** Kopfzeilen für net.http_post an eigene Edge Functions */
create or replace function private.intern_kopf()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'Content-Type', 'application/json',
    'x-kiez-intern', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'interner_aufruf')
  );
$$;
revoke all on function private.intern_kopf() from public, anon, authenticated;

/** Für die Edge Functions (../functions/_shared/grenze.ts istIntern): derselbe Schlüssel. Nur service_role. */
create or replace function public.intern_schluessel()
returns text language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'interner_aufruf';
$$;
revoke all on function public.intern_schluessel() from public, anon, authenticated;
grant execute on function public.intern_schluessel() to service_role;

-- Alle Stellen, die eine eigene Edge Function aufrufen, schicken den Schlüssel mit. Ersetzt wird nur die Kopfzeile, der
-- Rest der Funktion bleibt, wie er ist (queue_push aus 20261223000300_push_nachtruhe, publish_due_challenges aus
-- 20261228000100_geplant_veroeffentlichen).
do $$
declare
  v_alt constant text := '''{"Content-Type": "application/json"}''::jsonb';
  v_fn text;
  v_def text;
  v_job record;
begin
  foreach v_fn in array array['public.queue_push(uuid,text,text,text,text)', 'public.publish_due_challenges()'] loop
    if to_regprocedure(v_fn) is null then
      raise notice 'aufrufgrenzen: % gibt es nicht, übersprungen', v_fn;
      continue;
    end if;
    v_def := pg_get_functiondef(to_regprocedure(v_fn));
    if position('private.intern_kopf()' in v_def) > 0 then
      continue;
    end if;
    if position(v_alt in v_def) = 0 then
      raise exception 'aufrufgrenzen: Kopfzeile in % nicht gefunden', v_fn;
    end if;
    execute replace(v_def, v_alt, 'private.intern_kopf()');
  end loop;

  for v_job in
    select jobid, jobname, command from cron.job
     where jobname in ('fotos-aufraeumen', 'instagram-verlaengern', 'kalender-abgleich')
       and position('private.intern_kopf()' in command) = 0
  loop
    if position(v_alt in v_job.command) = 0 then
      raise exception 'aufrufgrenzen: Kopfzeile im Auftrag % nicht gefunden', v_job.jobname;
    end if;
    perform cron.alter_job(v_job.jobid, command := replace(v_job.command, v_alt, 'private.intern_kopf()'));
  end loop;
end;
$$;

-- Prüfung: alle fünf Aufrufer mit Schlüssel, Zähler leer, Schlüssel da
select
  (select count(*) from cron.job where jobname in ('fotos-aufraeumen', 'instagram-verlaengern', 'kalender-abgleich')
     and position('private.intern_kopf()' in command) > 0) as auftraege_mit_schluessel,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('queue_push', 'publish_due_challenges')
      and position('private.intern_kopf()' in pg_get_functiondef(p.oid)) > 0) as funktionen_mit_schluessel,
  (select length(public.intern_schluessel())) as schluessel_laenge,
  public.aufruf_pruefen('[{"k":"probe:migration","n":1,"s":60}]'::jsonb) as probe;
