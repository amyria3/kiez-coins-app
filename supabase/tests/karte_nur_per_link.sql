-- Prüft „Digitale Visitenkarte nur per Link“ (Migrationen 20261209000300 und 20261209000500, Maria, 09.12.2026, Entscheidungszweig Z1).
-- Geprüft wird die Abfrage als anon und als angemeldete fremde Person, nicht die Darstellung. Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e900-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','e9a@test.local'),
 ('00000000-0000-4000-e900-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','e9b@test.local');
insert into public.team_cards (id, user_id, slug, name, role, email, phone, enabled, card_key) values
 ('00000000-0000-4000-e900-0000000000c1', '00000000-0000-4000-e900-0000000000a1', 'linkonly', 'Lina Link', 'Gärtnerin',
  'l@test.local', '030 9', true, '0123456789abcdef');
-- Karte 31 Tage öffentlich, Mail und Telefon ausgeblendet (Standard), ein Link ausgeblendet: früher in Sitemap und Index
update public.team_cards set hidden = '{email,phone}', hidden_links = '{https://geheim.example}', links = '{https://offen.example,https://geheim.example}',
  public_since = now() - interval '31 days' where slug = 'linkonly';
insert into public.card_share_links (token, team_card_id, owner_id, expires_at) values
 (repeat('e9', 32), '00000000-0000-4000-e900-0000000000c1', '00000000-0000-4000-e900-0000000000a1', now() + interval '1 hour'),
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

-- Neuer Link zur Digitalen Visitenkarte: 2 Stunden alles
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a1","role":"authenticated"}';
do $$ declare v timestamptz; begin
  v := (public.create_card_share_link('00000000-0000-4000-e900-0000000000c1') ->> 'expires_at')::timestamptz;
  if v < now() + interval '119 minutes' or v > now() + interval '121 minutes' then raise exception 'FAIL: neuer Link nicht 2 Stunden: %', v; end if;
end $$;
reset role;

-- Gast im Web
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ declare r jsonb; begin
  -- In den 2 Stunden auf dem ersten Gerät: alles, auch Ausgeblendetes (erstes Gerät: Migration 20261209000900, Test
  -- link_erstes_geraet.sql)
  perform public.card_link_open(repeat('e9', 32), repeat('d9', 32));
  r := public.public_team_card(repeat('e9', 32), repeat('d9', 32));
  if r -> 'card' ->> 'email' is distinct from 'l@test.local' or r -> 'card' ->> 'phone' is distinct from '030 9' then
    raise exception 'FAIL: frischer Link zeigt Mail oder Telefon nicht';
  end if;
  if r -> 'card' -> 'links' is distinct from '["https://offen.example", "https://geheim.example"]'::jsonb then raise exception 'FAIL: frischer Link ohne alle Links: %', r -> 'card' -> 'links'; end if;
  -- Danach: dieselbe Karte, ohne ausgeblendete Angaben
  r := public.public_team_card(repeat('9e', 32));
  if r -> 'card' ->> 'name' is distinct from 'Lina Link' then raise exception 'FAIL: älterer Link zeigt die Karte nicht: %', r; end if;
  if r -> 'card' ->> 'email' is not null or r -> 'card' ->> 'phone' is not null then raise exception 'FAIL: älterer Link zeigt Ausgeblendetes'; end if;
  if r -> 'card' -> 'links' is distinct from '["https://offen.example"]'::jsonb then raise exception 'FAIL: älterer Link zeigt ausgeblendete Links: %', r -> 'card' -> 'links'; end if;
  if r ? 'expired' then raise exception 'FAIL: älterer Link gilt als abgelaufen'; end if;
  -- Alter 16-stelliger Schlüssel: nur „abgelaufen“, ohne Kurznamen oder Angaben
  if public.public_team_card('0123456789abcdef') is distinct from '{"expired": true}'::jsonb then raise exception 'FAIL: alter Schlüssel verrät mehr'; end if;
  -- Unbekannter Schlüssel: nichts
  if public.public_team_card(repeat('ab', 32)) is not null then raise exception 'FAIL: unbekannter Schlüssel liefert etwas'; end if;
  -- Suchmaschinen: weder Freigabe noch Angaben für Karten
  if public.public_index_erlaubt('karte', 'linkonly') then raise exception 'FAIL: Karte im Index erlaubt'; end if;
  if cardinality(public.public_index_angaben('karte', 'linkonly')) > 0 then raise exception 'FAIL: Angaben der Karte für Suchmaschinen'; end if;
end $$;
reset role;
-- Nichts ausgeblendet: Auch der ältere Link zeigt alles (Maria, 07.12.2026)
update public.team_cards set hidden = '{}', hidden_links = '{}' where slug = 'linkonly';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if public.public_team_card(repeat('9e', 32)) -> 'card' ->> 'phone' is distinct from '030 9' then raise exception 'FAIL: nicht Ausgeblendetes fehlt'; end if;
end $$;
reset role;
-- Karte aus: jeder Link nur „abgelaufen“
update public.team_cards set enabled = false where slug = 'linkonly';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if public.public_team_card(repeat('e9', 32)) is distinct from '{"expired": true}'::jsonb then raise exception 'FAIL: ausgeschaltete Karte über Link sichtbar'; end if;
end $$;
reset role;
update public.team_cards set enabled = true, hidden = '{email,phone}', hidden_links = '{https://geheim.example}' where slug = 'linkonly';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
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
  if public.public_team_card(repeat('9e', 32)) -> 'card' ->> 'email' is not null then raise exception 'FAIL: Angemeldete sehen Ausgeblendetes über älteren Link'; end if;
  if exists (select 1 from public.team_cards where slug = 'linkonly') then raise exception 'FAIL: Angemeldete Fremde lesen die Karte'; end if;
  -- Karte zur Gruppe: Fremde bekommen sie im Profil nicht
  if public.group_member_cards('00000000-0000-4000-e900-0000000000a1') <> '[]'::jsonb then raise exception 'FAIL: Fremde sehen die Karte im Profil'; end if;
end $$;
reset role;

-- Mitglied derselben Gruppe: sieht die ganze Karte, auch Ausgeblendetes (Maria, 09.12.2026: „wie beim Schaufenster“)
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e900-0000000000a3','00000000-0000-0000-0000-000000000000','authenticated','authenticated','e9c@test.local');
insert into public.groups (id, name, founder_id, invite_code, visibility) values
 ('00000000-0000-4000-e900-0000000000d1', 'Linkgarten', '00000000-0000-4000-e900-0000000000a1', 'LINKGA', 'invite');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-e900-0000000000d1', '00000000-0000-4000-e900-0000000000a1', 'founder'),
 ('00000000-0000-4000-e900-0000000000d1', '00000000-0000-4000-e900-0000000000a3', 'member') on conflict do nothing;
-- Gruppe ohne Schaufenster
delete from public.team_cards where user_id = '00000000-0000-4000-e900-0000000000a1' and id <> '00000000-0000-4000-e900-0000000000c1';
update public.team_cards set group_id = '00000000-0000-4000-e900-0000000000d1',
  hidden = '{email,phone}', enabled = true where slug = 'linkonly';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a3","role":"authenticated"}';
do $$ declare r jsonb := public.group_member_cards('00000000-0000-4000-e900-0000000000a1'); begin
  if jsonb_array_length(r) <> 1 then raise exception 'FAIL: Mitglied sieht die Karte nicht: %', r; end if;
  if r -> 0 ->> 'email' is distinct from 'l@test.local' or r -> 0 ->> 'phone' is null then raise exception 'FAIL: Mitglied sieht Mail oder Telefon nicht'; end if;
  if jsonb_array_length(r -> 0 -> 'links') <> 2 then raise exception 'FAIL: Mitglied sieht ausgeblendete Links nicht'; end if;
  if r -> 0 ->> 'group_name' is distinct from 'Linkgarten' then raise exception 'FAIL: Gruppe fehlt'; end if;
end $$;
reset role;
-- Rollen addieren sich (Maria, 09.12.2026): Angemeldet sieht man über den abgelaufenen Link, was die Rolle sieht
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a3","role":"authenticated"}';
do $$ declare r jsonb := public.public_team_card(repeat('9e', 32)) -> 'card'; begin
  if r ->> 'email' is distinct from 'l@test.local' or r ->> 'phone' is null or jsonb_array_length(r -> 'links') <> 2 then
    raise exception 'FAIL: Mitglied sieht über den abgelaufenen Link nicht alles: %', r;
  end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a1","role":"authenticated"}';
do $$ declare r jsonb := public.public_team_card(repeat('9e', 32)) -> 'card'; begin
  if r ->> 'phone' is null or jsonb_array_length(r -> 'links') < 2 then raise exception 'FAIL: Person sieht über den abgelaufenen Link nicht alles: %', r; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a2","role":"authenticated"}';
do $$ begin
  if public.public_team_card(repeat('9e', 32)) -> 'card' ->> 'email' is not null then raise exception 'FAIL: Fremde sehen über den abgelaufenen Link die Mail'; end if;
end $$;
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if public.public_team_card(repeat('9e', 32)) -> 'card' ->> 'email' is not null then raise exception 'FAIL: Gast sieht über den abgelaufenen Link die Mail'; end if;
end $$;
reset role;

-- Gruppe wird konspirativ: Die Karte ist nicht erreichbar, weder über den Link noch für Mitglieder (Daria, 02.12.2026)
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if public.public_team_card(repeat('e9', 32)) -> 'card' ->> 'name' is null then raise exception 'FAIL: Karte zur Gruppe über den Link nicht erreichbar: %', public.public_team_card(repeat('e9', 32)); end if;
end $$;
reset role;
update public.groups set visibility = 'hidden' where id = '00000000-0000-4000-e900-0000000000d1';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if public.public_team_card(repeat('e9', 32)) is distinct from '{"expired": true}'::jsonb then raise exception 'FAIL: Karte zur konspirativen Gruppe über den Link erreichbar'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a3","role":"authenticated"}';
do $$ begin
  if public.group_member_cards('00000000-0000-4000-e900-0000000000a1') <> '[]'::jsonb then raise exception 'FAIL: Karte zur konspirativen Gruppe im Profil'; end if;
end $$;
reset role;
-- … und die Karte gibt es für die Person selbst nicht mehr; die Daten bleiben (Maria, 09.12.2026)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a1","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.team_cards where slug = 'linkonly') then raise exception 'FAIL: Karte zur konspirativen Gruppe für die Person sichtbar'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.team_cards where slug = 'linkonly') then raise exception 'FAIL: Daten der Karte gelöscht'; end if;
end $$;
update public.groups set visibility = 'invite' where id = '00000000-0000-4000-e900-0000000000d1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a1","role":"authenticated"}';
do $$ begin
  if not exists (select 1 from public.team_cards where slug = 'linkonly') then raise exception 'FAIL: Karte nach „Etwas exklusiver“ nicht wieder da'; end if;
end $$;
reset role;
-- Ausgeschaltete Karte: auch Mitglieder sehen nichts; Gäste dürfen die Abfrage gar nicht aufrufen
update public.team_cards set enabled = false where slug = 'linkonly';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e900-0000000000a3","role":"authenticated"}';
do $$ begin
  if public.group_member_cards('00000000-0000-4000-e900-0000000000a1') <> '[]'::jsonb then raise exception 'FAIL: ausgeschaltete Karte sichtbar'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon', 'public.group_member_cards(uuid)', 'execute') then raise exception 'FAIL: Gäste rufen group_member_cards auf'; end if;
end $$;

select 'karte_nur_per_link: alles in Ordnung' as ergebnis;
rollback;
