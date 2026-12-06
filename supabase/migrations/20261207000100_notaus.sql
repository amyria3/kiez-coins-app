-- Notaus für Funktionen (Daria, 2026-12-04: „bestimmte Sachen für Nutzer ausschalten, damit ich bei Sicherheitslücken
-- vorübergehend reagieren kann“).
--
-- Eine Zeile je Funktion in public.notaus. abgeschaltet = true sperrt sie sofort für alle, ohne neuen Build, ohne
-- App-Update und ohne Code: Supabase › Table Editor › notaus › Häkchen bei „abgeschaltet“ setzen, speichern. Wieder an:
-- Häkchen raus. Anleitung und Übersicht der Rollen: Documentation, kiez-coins/cra/notaus-und-rollen.md.
--
-- Wirkung auf dem Server, nicht in der App: Eine Lücke nutzt man über die Schnittstelle, nicht über die Knöpfe der
-- App. Deshalb prüft PostgREST vor jeder Anfrage public.notaus_pruefen() (pgrst.db_pre_request, empfohlener Weg von
-- PostgREST und Supabase für Sperren vor jeder Anfrage). Trifft die Anfrage einen Pfad einer abgeschalteten Funktion,
-- antwortet sie mit 503 und dem Satz „… ist vorübergehend abgeschaltet“. Das gilt für die App jeder Version, die
-- Web-App, kiezcoins.de/s/… (api/s.mjs) und die Edge Functions, auch für Moderatorinnen.
-- Ist nichts abgeschaltet, kostet die Prüfung eine Abfrage auf eine Tabelle mit sechs Zeilen.
-- Fehler in der Prüfung selbst sperren nie die ganze App: Dann gilt die Anfrage als erlaubt.
--
-- Was zu einer Funktion gehört, steht in der Spalte pfade (Pfad der Anfrage, wie PostgREST ihn sieht). Ausnahme:
-- karte_mail wirkt erst, wenn die Edge Function visitenkarte-mail mit der Prüfung ausgerollt ist (sie fragt
-- public.notaus_aus('karte_mail')); gaeste sperrt alles, was ohne Anmeldung kommt, außer Texten und Versionsabfrage.
--
-- Rückgängig, falls die Prüfung je stört:
--   alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
-- Läuft auch mehrfach ohne Fehler.

create table if not exists public.notaus (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null,
  beschreibung text not null,
  abgeschaltet boolean not null default false,
  grund text,
  pfade text[] not null default '{}',
  geaendert_am timestamptz not null default now()
);
comment on table public.notaus is
  'Notaus: abgeschaltet = true sperrt die Funktion sofort für alle. Anleitung: Documentation, kiez-coins/cra/notaus-und-rollen.md';
comment on column public.notaus.abgeschaltet is 'Häkchen setzen = Funktion für alle aus. Häkchen raus = wieder an.';
comment on column public.notaus.grund is 'Optional: steht in der Fehlermeldung, z. B. „Wir prüfen eine Lücke.“';
comment on column public.notaus.pfade is 'Anfragen, die gesperrt werden (/rpc/<funktion> oder /<tabelle>)';

alter table public.notaus enable row level security;
-- Lesen dürfen alle (die App kann damit später Knöpfe ausblenden); es steht nichts Geheimes darin
drop policy if exists notaus_lesen on public.notaus;
create policy notaus_lesen on public.notaus for select to anon, authenticated using (true);
-- Umlegen: im SQL-Editor oder Table Editor (Rolle postgres) und durch Moderatorinnen, für eine spätere Admin-Seite
drop policy if exists notaus_umlegen on public.notaus;
create policy notaus_umlegen on public.notaus for update to authenticated
  using ((select public.is_moderator())) with check ((select public.is_moderator()));
grant select on public.notaus to anon, authenticated;
grant update (abgeschaltet, grund) on public.notaus to authenticated;

create or replace function public.notaus_stempel()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.geaendert_am := now();
  return new;
end;
$$;
drop trigger if exists notaus_stempel on public.notaus;
create trigger notaus_stempel before update on public.notaus for each row execute function public.notaus_stempel();

-- Zuerst die Funktionen, bei denen persönliche Angaben nach außen gehen. Alle an (AGENTS.md: nichts ist von Anfang an
-- aus). Neue Funktion: Zeile einfügen, Pfade aus api/, src/data und supabase/functions zusammensuchen.
insert into public.notaus (key, name, beschreibung, pfade) values
  ('visitenkarte_oeffentlich', 'Öffentliche Visitenkarten',
   'Visitenkarten von Personen ansehen und finden, in App, Web und unter kiezcoins.de/karte/…',
   '{/rpc/public_team_card,/rpc/public_person_card_slugs,/rpc/visitenkarte_suche}'),
  ('schaufenster_oeffentlich', 'Öffentliche Schaufenster',
   'Schaufenster für Gäste und Nicht-Mitglieder: Seite kiezcoins.de/s/…, Suche, Sitemap, Mail der Karte. Mitglieder sehen ihr Schaufenster weiter.',
   '{/rpc/public_showcase,/rpc/public_showcase_full,/rpc/public_showcase_redirect,/rpc/public_showcase_slug_of,/rpc/public_showcase_slugs,/rpc/schaufenster_suche}'),
  ('teilen_links', 'Teilen-Links und Kartenschlüssel',
   'Links mit Schlüssel (QR, NFC, Link, Mail), die ausgeblendete Angaben zeigen; neue Links erstellen; geteilte Posts unter kiezcoins.de/c/…',
   '{/rpc/showcase_card_fields,/rpc/public_person_card_open,/rpc/create_card_share_link,/card_share_links,/rpc/shared_post}'),
  ('karte_mail', 'Visitenkarte per Mail',
   'Alle Mails der Edge Function visitenkarte-mail: Karte senden, an sich selbst, Kontakt schicken. Wirkt, sobald die Funktion mit der Prüfung ausgerollt ist.',
   '{}'),
  ('weiterposten', 'Weiterposten',
   'Posts auf Bluesky, Mastodon, Instagram, Facebook und LinkedIn teilen (Edge Function weiterposten)',
   '{/crosspost_accounts,/crosspost_posts,/crosspost_event_posts,/rpc/crosspost_accounts_of,/rpc/crosspost_save,/rpc/share_challenge}'),
  ('gaeste', 'Alles ohne Anmeldung',
   'Notbremse: sperrt jede Anfrage ohne Anmeldung (Gäste, öffentliche Seiten, Registrierung ohne Mail). Texte und Versionsabfrage bleiben.',
   '{}')
on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung, pfade = excluded.pfade;

-- Für Edge Functions und die App: Ist die Funktion abgeschaltet? Unbekannter Schlüssel: nein.
create or replace function public.notaus_aus(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select n.abgeschaltet from public.notaus n where n.key = p_key), false);
$$;
revoke all on function public.notaus_aus(text) from public;
grant execute on function public.notaus_aus(text) to anon, authenticated, service_role;

-- Läuft vor jeder Anfrage an die Schnittstelle (pgrst.db_pre_request)
create or replace function public.notaus_pruefen()
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_path text;
  v_role text;
  v_name text;
  v_grund text;
begin
  begin
    -- Schneller Ausstieg im Normalfall
    if not exists (select 1 from public.notaus where abgeschaltet) then
      return;
    end if;
    v_path := coalesce(current_setting('request.path', true), '');
    v_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'anon');
    select n.name, n.grund into v_name, v_grund
      from public.notaus n
     where n.abgeschaltet
       and (v_path = any (n.pfade)
            or (n.key = 'gaeste' and v_role = 'anon'
                and v_path not in ('/app_texts', '/rpc/app_release', '/rpc/notaus_aus', '/notaus')))
     limit 1;
  exception when others then
    -- Die Prüfung selbst darf nie die ganze App sperren
    return;
  end;
  if v_name is not null then
    raise sqlstate 'PT503' using
      message = v_name || ' ist vorübergehend abgeschaltet.' || coalesce(' ' || nullif(trim(v_grund), ''), ''),
      hint = 'notaus';
  end if;
end;
$$;
revoke all on function public.notaus_pruefen() from public;
grant execute on function public.notaus_pruefen() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.notaus_pruefen';
notify pgrst, 'reload config';
