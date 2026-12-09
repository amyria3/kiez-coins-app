-- Prüft „Alles sieht nur das erste Gerät“ (Migration 20261209000900, Maria Arkadieff, 09.12.2026) und die Kontaktdatei,
-- die andere weitergeben. Geprüft wird die Abfrage als anon und als angemeldete Person, nicht die Darstellung. Bricht
-- mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

-- A: Person der Karte, B: Mitglied der Gruppe, C: angemeldet und fremd
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f900-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f9a@test.local'),
 ('00000000-0000-4000-f900-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f9b@test.local'),
 ('00000000-0000-4000-f900-0000000000a3','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f9c@test.local');
insert into public.groups (id, name, founder_id, invite_code, visibility) values
 ('00000000-0000-4000-f900-0000000000d1', 'Geraetegarten', '00000000-0000-4000-f900-0000000000a1', 'GERAET', 'invite');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-f900-0000000000d1', '00000000-0000-4000-f900-0000000000a1', 'founder'),
 ('00000000-0000-4000-f900-0000000000d1', '00000000-0000-4000-f900-0000000000a2', 'member') on conflict do nothing;
insert into public.team_cards (id, user_id, slug, name, role, email, phone, enabled) values
 ('00000000-0000-4000-f900-0000000000c1', '00000000-0000-4000-f900-0000000000a1', 'erstgeraet', 'Erika Erst', 'Imkerin',
  'e@test.local', '030 9', true);
-- Mail ausgeblendet, Telefon nicht, ein Link ausgeblendet
update public.team_cards set group_id = '00000000-0000-4000-f900-0000000000d1', hidden = '{email}',
  links = '{https://offen.example,https://geheim.example}', hidden_links = '{https://geheim.example}'
 where slug = 'erstgeraet';
insert into public.card_share_links (token, team_card_id, owner_id, expires_at) values
 (repeat('f1', 32), '00000000-0000-4000-f900-0000000000c1', '00000000-0000-4000-f900-0000000000a1', now() + interval '1 hour'),
 (repeat('f2', 32), '00000000-0000-4000-f900-0000000000c1', '00000000-0000-4000-f900-0000000000a1', now() + interval '1 hour'),
 (repeat('f3', 32), '00000000-0000-4000-f900-0000000000c1', '00000000-0000-4000-f900-0000000000a1', now() - interval '1 minute');

-- Die alte Abfrage für den Hinweis gibt es nicht mehr, die neuen stehen im Notaus
do $$ begin
  if to_regprocedure('public.card_link_fresh(text)') is not null then raise exception 'FAIL: card_link_fresh gibt es noch'; end if;
  if to_regprocedure('public.public_team_card(text)') is not null then raise exception 'FAIL: alte public_team_card gibt es noch'; end if;
  if not (select pfade @> '{/rpc/card_link_open,/rpc/public_team_card_weitergabe,/rpc/public_team_card}' from public.notaus where key = 'teilen_links') then
    raise exception 'FAIL: Notaus sperrt die neuen Abfragen nicht';
  end if;
  if exists (select 1 from public.notaus where pfade && array['/rpc/card_link_fresh']) then raise exception 'FAIL: Notaus nennt card_link_fresh'; end if;
end $$;

-- Gast, erstes Gerät (Kennung von der Datenbank) und zweites Gerät
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
create temp table geraet (kennung text) on commit drop;
do $$ declare o jsonb; r jsonb; d text; begin
  -- Linkvorschau ohne Kennung: Karte ohne Ausgeblendetes, nichts gebunden
  r := public.public_team_card(repeat('f1', 32)) -> 'card';
  if r ->> 'name' is distinct from 'Erika Erst' or r ->> 'email' is not null then raise exception 'FAIL: ohne Kennung: %', r; end if;
  if r ->> 'phone' is distinct from '030 9' then raise exception 'FAIL: nicht Ausgeblendetes fehlt ohne Kennung'; end if;
  -- Erstes Öffnen ohne gespeicherte Kennung: Die Datenbank erzeugt eine und bindet den Link
  o := public.card_link_open(repeat('f1', 32));
  d := o ->> 'device';
  if o ->> 'state' is distinct from 'alles' or d !~ '^[0-9a-f]{64}$' then raise exception 'FAIL: erstes Öffnen: %', o; end if;
  insert into geraet values (d);
  r := public.public_team_card(repeat('f1', 32), d) -> 'card';
  if r ->> 'email' is distinct from 'e@test.local' or jsonb_array_length(r -> 'links') <> 2 then raise exception 'FAIL: erstes Gerät sieht nicht alles: %', r; end if;
  -- Dasselbe Gerät noch einmal: weiter alles
  if public.card_link_open(repeat('f1', 32), d) ->> 'state' is distinct from 'alles' then raise exception 'FAIL: erstes Gerät beim zweiten Öffnen'; end if;
  -- Zweites Gerät: Karte ohne Ausgeblendetes, Hinweis „anderes Gerät“
  o := public.card_link_open(repeat('f1', 32), repeat('0b', 32));
  if o ->> 'state' is distinct from 'anderes_geraet' then raise exception 'FAIL: zweites Gerät: %', o; end if;
  r := public.public_team_card(repeat('f1', 32), repeat('0b', 32)) -> 'card';
  if r ->> 'email' is not null or r -> 'links' is distinct from '["https://offen.example"]'::jsonb then raise exception 'FAIL: zweites Gerät sieht Ausgeblendetes: %', r; end if;
  if r ->> 'phone' is distinct from '030 9' then raise exception 'FAIL: zweites Gerät ohne nicht Ausgeblendetes'; end if;
  -- Ohne Kennung nach dem Binden: neue Kennung, also anderes Gerät
  if public.card_link_open(repeat('f1', 32)) ->> 'state' is distinct from 'anderes_geraet' then raise exception 'FAIL: neue Kennung bekommt den Link'; end if;
  -- Kennung raten geht nicht über die Prüfsumme: eine falsche Form zählt als keine
  if public.public_team_card(repeat('f1', 32), 'abc') -> 'card' ->> 'email' is not null then raise exception 'FAIL: falsche Kennung sieht Ausgeblendetes'; end if;
  -- Älter als 2 Stunden: auch das erste Gerät sieht Ausgeblendetes nicht mehr
  o := public.card_link_open(repeat('f3', 32), d);
  if o ->> 'state' is distinct from 'abgelaufen' then raise exception 'FAIL: alter Link: %', o; end if;
  if public.public_team_card(repeat('f3', 32), d) -> 'card' ->> 'email' is not null then raise exception 'FAIL: alter Link zeigt Ausgeblendetes'; end if;
  -- Unbekannt oder alter 16-stelliger Schlüssel: nichts
  if public.card_link_open(repeat('ab', 32)) is not null then raise exception 'FAIL: unbekannter Link liefert etwas'; end if;
  if public.card_link_open('0123456789abcdef') is not null then raise exception 'FAIL: 16-stelliger Schlüssel liefert etwas'; end if;
  -- Weitergeben durch andere: ohne Ausgeblendetes, auch wenn dieses Gerät gerade alles sieht
  r := public.public_team_card_weitergabe(repeat('f1', 32));
  if r ->> 'email' is not null or r -> 'links' is distinct from '["https://offen.example"]'::jsonb or r ->> 'phone' is distinct from '030 9' then
    raise exception 'FAIL: Weitergabe des Gastes: %', r;
  end if;
  if r ? 'card_key' or r ? 'id' then raise exception 'FAIL: Weitergabe nennt Schlüssel oder Kennung der Karte'; end if;
end $$;
reset role;
-- In der Tabelle steht nur die Prüfsumme der Kennung
do $$ begin
  if (select device_hash from public.card_share_links where token = repeat('f1', 32)) = (select kennung from geraet) then
    raise exception 'FAIL: Kennung steht im Klartext';
  end if;
  if (select device_hash is null or opened_at is null from public.card_share_links where token = repeat('f1', 32)) then
    raise exception 'FAIL: Link nicht gebunden';
  end if;
end $$;

-- Die Person probiert ihren eigenen Link aus: sieht alles, bindet ihn aber nicht
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f900-0000000000a1","role":"authenticated"}';
do $$ begin
  if public.card_link_open(repeat('f2', 32), repeat('0a', 32)) ->> 'state' is distinct from 'alles' then raise exception 'FAIL: Person sieht eigenen Link nicht ganz'; end if;
  if public.public_team_card_weitergabe(repeat('f2', 32)) ->> 'email' is not null then raise exception 'FAIL: Weitergabe enthält Ausgeblendetes'; end if;
end $$;
reset role;
-- Mitglied der Gruppe: ebenso
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f900-0000000000a2","role":"authenticated"}';
do $$ begin
  if public.card_link_open(repeat('f2', 32), repeat('0c', 32)) ->> 'state' is distinct from 'alles' then raise exception 'FAIL: Mitglied sieht Link nicht ganz'; end if;
  if public.public_team_card(repeat('f2', 32)) -> 'card' ->> 'email' is distinct from 'e@test.local' then raise exception 'FAIL: Mitglied sieht ohne Kennung nicht alles'; end if;
  if public.public_team_card_weitergabe(repeat('f2', 32)) ->> 'email' is not null then raise exception 'FAIL: Weitergabe des Mitglieds enthält Ausgeblendetes'; end if;
end $$;
reset role;
do $$ begin
  if (select device_hash from public.card_share_links where token = repeat('f2', 32)) is not null then
    raise exception 'FAIL: Person oder Mitglied hat den Link gebunden';
  end if;
end $$;
-- Angemeldet und fremd: das erste Gerät, wie ein Gast
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f900-0000000000a3","role":"authenticated"}';
do $$ begin
  if public.card_link_open(repeat('f2', 32), repeat('0d', 32)) ->> 'state' is distinct from 'alles' then raise exception 'FAIL: Fremde bekommen den freien Link nicht'; end if;
  if public.public_team_card(repeat('f2', 32), repeat('0d', 32)) -> 'card' ->> 'email' is distinct from 'e@test.local' then raise exception 'FAIL: erstes Gerät der Fremden sieht nicht alles'; end if;
  if public.public_team_card(repeat('f2', 32), repeat('0e', 32)) -> 'card' ->> 'email' is not null then raise exception 'FAIL: anderes Gerät der Fremden sieht alles'; end if;
end $$;
reset role;

-- Karte eines Schaufensters: Angaben nur für die Karte ebenso nur für das erste Gerät
insert into public.showcases (id, group_id, name, slug, visibility, phone, card_only, card_enabled)
values ('00000000-0000-4000-f900-0000000000e1', '00000000-0000-4000-f900-0000000000d1', 'Geraeteladen', 'geraeteladen', 'public',
        '030 777', array['phone'], true);
insert into public.card_share_links (token, showcase_id, owner_id, expires_at) values
 (repeat('f4', 32), '00000000-0000-4000-f900-0000000000e1', '00000000-0000-4000-f900-0000000000a1', now() + interval '1 hour');
do $$ begin
  if not public.showcase_online('00000000-0000-4000-f900-0000000000e1') then
    raise notice 'Schaufenster lokal nicht online, Teil übersprungen';
    return;
  end if;
end $$;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-f900-0000000000e1') then return; end if;
  if public.showcase_card_fields('geraeteladen', repeat('f4', 32)) is not null then raise exception 'FAIL: Schaufenster ohne Kennung zeigt Ausgeblendetes'; end if;
  if public.card_link_open(repeat('f4', 32), repeat('1a', 32)) ->> 'state' is distinct from 'alles' then raise exception 'FAIL: Schaufenster erstes Öffnen'; end if;
  if public.showcase_card_fields('geraeteladen', repeat('f4', 32), repeat('1a', 32)) ->> 'phone' is distinct from '030 777' then raise exception 'FAIL: erstes Gerät sieht Telefon nicht'; end if;
  if public.showcase_card_fields('geraeteladen', repeat('f4', 32), repeat('1b', 32)) is not null then raise exception 'FAIL: zweites Gerät sieht Ausgeblendetes'; end if;
  if public.card_link_open(repeat('f4', 32), repeat('1b', 32)) ->> 'state' is distinct from 'anderes_geraet' then raise exception 'FAIL: Schaufenster zweites Gerät'; end if;
end $$;
reset role;
-- Mitglied der Gruppe sieht die Angaben aus seiner Rolle, ohne Kennung
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f900-0000000000a2","role":"authenticated"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-f900-0000000000e1') then return; end if;
  if public.showcase_card_fields('geraeteladen', repeat('f4', 32)) ->> 'phone' is distinct from '030 777' then raise exception 'FAIL: Mitglied sieht Telefon des Schaufensters nicht'; end if;
end $$;
reset role;

select 'link_erstes_geraet: alles in Ordnung' as ergebnis;
rollback;
