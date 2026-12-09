-- Prüft „Digitale Visitenkarte nur per Link“ (Migration 20261209000300, Maria, 09.12.2026, Entscheidungszweig Z1).
-- Geprüft wird die Abfrage als anon und als angemeldete fremde Person, nicht die Darstellung. Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e900-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','e9a@test.local'),
 ('00000000-0000-4000-e900-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','e9b@test.local');
insert into public.team_cards (id, user_id, slug, name, role, email, phone, enabled, card_key) values
 ('00000000-0000-4000-e900-0000000000c1', '00000000-0000-4000-e900-0000000000a1', 'linkonly', 'Lina Link', 'Gärtnerin',
  'l@test.local', '030 9', true, '0123456789abcdef');
-- Karte 31 Tage öffentlich, nichts ausgeblendet: der Fall, der früher in Sitemap, Suche und Index stand
update public.team_cards set hidden = '{}', hidden_links = '{}', public_since = now() - interval '31 days' where slug = 'linkonly';
insert into public.card_share_links (token, team_card_id, owner_id, expires_at) values
 (repeat('e9', 32), '00000000-0000-4000-e900-0000000000c1', '00000000-0000-4000-e900-0000000000a1', now() + interval '1 day'),
 (repeat('9e', 32), '00000000-0000-4000-e900-0000000000c1', '00000000-0000-4000-e900-0000000000a1', now() - interval '1 minute');

-- Die offenen Abfragen gibt es nicht mehr
do $$ begin
  if to_regprocedure('public.public_person_card_open(text)') is not null then raise exception 'FAIL: offene Karte gibt es noch'; end if;
  if to_regprocedure('public.public_person_card_slugs()') is not null then raise exception 'FAIL: Kartenliste für die Sitemap gibt es noch'; end if;
  if to_regprocedure('public.visitenkarte_suche(text, integer)') is not null then raise exception 'FAIL: Kartensuche gibt es noch'; end if;
  if exists (select 1 from public.notaus where pfade && array['/rpc/public_person_card_open', '/rpc/public_person_card_slugs', '/rpc/visitenkarte_suche']) then
    raise exception 'FAIL: Notaus nennt entfernte Abfragen';
  end if;
end $$;

-- Gast im Web
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ declare r jsonb; begin
  -- Gültiger Link: die Karte, mit Mail und Telefon
  r := public.public_team_card(repeat('e9', 32));
  if r -> 'card' ->> 'email' is distinct from 'l@test.local' then raise exception 'FAIL: gültiger Link zeigt die Karte nicht'; end if;
  -- Abgelaufener Link und alter dauerhafter Schlüssel: nur „abgelaufen“, ohne Kurznamen oder Angaben
  foreach r in array array[public.public_team_card(repeat('9e', 32)), public.public_team_card('0123456789abcdef')] loop
    if r is distinct from '{"expired": true}'::jsonb then raise exception 'FAIL: abgelaufener Schlüssel verrät mehr: %', r; end if;
  end loop;
  -- Unbekannter Schlüssel: nichts
  if public.public_team_card(repeat('ab', 32)) is not null then raise exception 'FAIL: unbekannter Schlüssel liefert etwas'; end if;
  -- Suchmaschinen: weder Freigabe noch Angaben für Karten
  if public.public_index_erlaubt('karte', 'linkonly') then raise exception 'FAIL: Karte im Index erlaubt'; end if;
  if cardinality(public.public_index_angaben('karte', 'linkonly')) > 0 then raise exception 'FAIL: Angaben der Karte für Suchmaschinen'; end if;
end $$;
-- Tabellen bleiben für Gäste zu
do $$ begin
  if has_table_privilege('anon', 'public.team_cards', 'select')
     and exists (select 1 from pg_policies where tablename = 'team_cards' and 'anon' = any (roles) and cmd in ('SELECT', 'ALL')) then
    raise exception 'FAIL: Gäste lesen team_cards';
  end if;
end $$;
reset role;

-- Angemeldet, fremd: dasselbe
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a2","role":"authenticated"}';
do $$ begin
  if public.public_team_card(repeat('9e', 32)) is distinct from '{"expired": true}'::jsonb then raise exception 'FAIL: Angemeldete sehen mehr bei abgelaufenem Link'; end if;
  if exists (select 1 from public.team_cards where slug = 'linkonly') then raise exception 'FAIL: Angemeldete Fremde lesen die Karte'; end if;
end $$;
reset role;

select 'karte_nur_per_link: alles in Ordnung' as ergebnis;
rollback;
