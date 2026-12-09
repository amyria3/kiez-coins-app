-- Gruppencodes gegen Raten schützen (Daria, 09.12.2026; Befund 7 der Sicherheitsaufnahme vom 07.12.2026).
--
-- 1. Abrufgrenze: Von einem Internetanschluss aus lassen sich höchstens 6 verschiedene Einladungscodes pro Stunde
--    prüfen (Daria: „Lets do 6 Codes pro Stunde“, je Anschluss der absendenden Person). Derselbe Code zählt nur
--    einmal, wer also einen echten Link mehrmals öffnet, stößt nie an die Grenze. Es gilt für die Vorschau
--    (group_invite_preview, auch ohne Anmeldung) und für das Beitreten (join_group), sonst könnte man über das
--    Beitreten weiterraten. Die Adresse kommt aus der Kopfzeile x-forwarded-for, wie es Supabase beschreibt
--    (https://supabase.com/docs/guides/api/securing-your-api). Codes bleiben bei 6 Zeichen: Längere wären mühsamer
--    abzutippen, und bei 6 Versuchen pro Stunde ist Raten praktisch ausgeschlossen.
-- 2. Konspirative Gruppen (visibility 'hidden'): Die Vorschau nennt den Namen nicht mehr, nur dass die Einladung gültig
--    ist. Den Namen sieht man nach dem Beitritt. Mitglieder bekommen ihn wie bisher.
--
-- Antwort der Vorschau: null, wenn es den Code nicht gibt; {limited: true} über der Grenze; sonst {name, full, member},
-- name ist null bei einer konspirativen Gruppe für Nicht-Mitglieder.
-- Voraussetzung: 20261202001100. Läuft auch ein zweites Mal ohne Fehler.

-- Eigenes Schema, das die API nicht ausliefert
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.invite_code_attempts (
  ip text not null,
  code_hash text not null,
  tried_at timestamptz not null default now()
);
create index if not exists invite_code_attempts_ip_idx on private.invite_code_attempts (ip, tried_at desc);
create index if not exists invite_code_attempts_tried_idx on private.invite_code_attempts (tried_at);
alter table private.invite_code_attempts enable row level security;
revoke all on table private.invite_code_attempts from public, anon, authenticated;

create or replace function public.invite_codes_per_hour()
returns integer language sql immutable set search_path = '' as $$
  select 6;
$$;

-- true, wenn dieser Anschluss den Code prüfen darf. Merkt sich den Versuch (nur als Prüfsumme, nicht den Code).
create or replace function private.invite_code_allowed(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ip text := nullif(btrim(split_part(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ',', 1)), '');
  v_hash text := md5(upper(btrim(coalesce(p_code, ''))));
begin
  -- Ohne Adresse (SQL-Editor, Aufrufe aus der Datenbank selbst) gibt es keinen Anschluss zu zählen.
  -- Über die API setzt das Gateway die Kopfzeile immer.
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
revoke all on function private.invite_code_allowed(text) from public, anon, authenticated;

create or replace function public.invite_code_limit_text()
returns text language sql immutable set search_path = '' as $$
  select format('Von Deinem Internetanschluss aus wurden in der letzten Stunde schon %s verschiedene Einladungscodes geprüft. '
    || 'Mehr lässt KiezCoins nicht zu, damit niemand Codes erraten kann. Spätestens in einer Stunde geht es wieder.',
    public.invite_codes_per_hour());
$$;

create or replace function public.group_invite_preview(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group public.groups%rowtype;
  v_member boolean;
begin
  if not private.invite_code_allowed(p_code) then
    return jsonb_build_object('limited', true);
  end if;
  select g.* into v_group from public.groups g where g.invite_code = upper(btrim(p_code));
  if v_group.id is null then
    return null;
  end if;
  v_member := exists (select 1 from public.group_members m where m.group_id = v_group.id and m.user_id = (select auth.uid()));
  return jsonb_build_object(
    'name', case when v_group.visibility = 'hidden' and not v_member then null else v_group.name end,
    'full', (select count(*) from public.group_members m where m.group_id = v_group.id) >= public.group_max_members(),
    'member', v_member
  );
end;
$$;
revoke all on function public.group_invite_preview(text) from public;
grant execute on function public.group_invite_preview(text) to anon, authenticated;

-- Wie in 20261202001000, davor die Abrufgrenze. Unbekannter Code: null statt Fehler, denn ein Fehler rollt die ganze
-- Anfrage zurück, auch den gezählten Versuch, und über das Beitreten ließe sich dann unbegrenzt raten.
-- Die App meldet bei null „Diesen Code gibt es nicht.“
create or replace function public.join_group(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.invite_code_allowed(p_code) then
    perform public.group_error(public.invite_code_limit_text(), 'code_limit');
  end if;
  select g.id into v_id from public.groups g where g.invite_code = upper(btrim(p_code));
  if v_id is null then
    return null;
  end if;
  if exists (select 1 from public.group_members m where m.group_id = v_id and m.user_id = auth.uid()) then
    return v_id;
  end if;
  perform public.check_group_slot();
  perform public.check_group_room(v_id);
  insert into public.group_members (group_id, user_id) values (v_id, auth.uid());
  return v_id;
end;
$$;
