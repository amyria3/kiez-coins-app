-- Prüft „Etwas exklusiver“ ohne Schlüssel und die Links des Teams (Migration 20261209001100, Maria Arkadieff,
-- 2026-12-09, Funde 2 und 3). Geprüft wird die Abfrage als anon und als angemeldete Person, nicht die Darstellung.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

create temp table links (wer text, token text) on commit drop;
grant all on links to anon, authenticated;

-- A: Gründer:in, B: darf posten, C: Mitglied ohne Postrecht, D: angemeldet und fremd
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f110-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f11a@test.local'),
 ('00000000-0000-4000-f110-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f11b@test.local'),
 ('00000000-0000-4000-f110-0000000000a3','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f11c@test.local'),
 ('00000000-0000-4000-f110-0000000000a4','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f11d@test.local');
insert into public.groups (id, name, founder_id, invite_code, visibility) values
 ('00000000-0000-4000-f110-0000000000d1', 'Rahmenhaus', '00000000-0000-4000-f110-0000000000a1', 'RAHMEN', 'invite'),
 ('00000000-0000-4000-f110-0000000000d2', 'Verborgen', '00000000-0000-4000-f110-0000000000a1', 'VERBRG', 'hidden');
insert into public.group_members (group_id, user_id, role, can_post_showcase) values
 ('00000000-0000-4000-f110-0000000000d1', '00000000-0000-4000-f110-0000000000a1', 'founder', true),
 ('00000000-0000-4000-f110-0000000000d1', '00000000-0000-4000-f110-0000000000a2', 'member', true),
 ('00000000-0000-4000-f110-0000000000d1', '00000000-0000-4000-f110-0000000000a3', 'member', false) on conflict do nothing;
-- „Etwas exklusiver“, Telefon ausgeblendet, Mail nicht; Posten nur fürs Team
insert into public.showcases (id, group_id, name, slug, visibility, about, kiez, email, phone, card_only, card_enabled, posters)
values ('00000000-0000-4000-f110-0000000000e1', '00000000-0000-4000-f110-0000000000d1', 'Rahmenhaus', 'rahmenhaus', 'invite',
        'Kurztext', 'Lindenau', 'hallo@rahmen.test', '030 111', array['phone'], true, 'team');
-- Konspirativ: kein Rahmen
insert into public.showcases (id, group_id, name, slug, visibility, card_enabled)
values ('00000000-0000-4000-f110-0000000000e2', '00000000-0000-4000-f110-0000000000d2', 'Verborgen', 'verborgen-rahmen', 'hidden', true);

-- Neue Spalte, Notaus
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'card_share_links' and column_name = 'ohne_ausgeblendetes') then
    raise exception 'FAIL: Spalte ohne_ausgeblendetes fehlt';
  end if;
  if not (select pfade @> '{/rpc/showcase_frame}' from public.notaus where key = 'schaufenster_oeffentlich') then
    raise exception 'FAIL: Notaus sperrt showcase_frame nicht';
  end if;
end $$;

do $$ begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then
    raise notice 'Schaufenster lokal nicht online, Test übersprungen';
  end if;
end $$;

-- Gast: Rahmen ohne Angaben, public_showcase weiter null, konspirativ nichts
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ declare r jsonb; begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  if public.public_showcase('rahmenhaus') is not null then raise exception 'FAIL: public_showcase gibt „Etwas exklusiver“ heraus'; end if;
  r := public.showcase_frame('rahmenhaus');
  if r ->> 'name' is distinct from 'Rahmenhaus' or r ->> 'about' is distinct from 'Kurztext' or (r ->> 'nur_rahmen')::boolean is not true then
    raise exception 'FAIL: Rahmen: %', r;
  end if;
  if r ->> 'email' is not null or r ->> 'phone' is not null or r ->> 'address' is not null or r ->> 'cover_path' is not null
     or jsonb_array_length(r -> 'entries') <> 0 or jsonb_array_length(r -> 'links') <> 0 or (r ->> 'search_listing')::boolean then
    raise exception 'FAIL: Rahmen gibt Angaben heraus: %', r;
  end if;
  if public.showcase_frame('verborgen-rahmen') is not null then raise exception 'FAIL: Rahmen bei „Konspirativ“'; end if;
  if public.showcase_frame('gibt-es-nicht') is not null then raise exception 'FAIL: Rahmen ohne Schaufenster'; end if;
end $$;
reset role;

-- Gründer:in: Link wie bisher, 2 Std., erstes Gerät sieht alles
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f110-0000000000a1","role":"authenticated"}';
do $$ declare r jsonb; begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  r := public.create_card_share_link(null, '00000000-0000-4000-f110-0000000000e1');
  if (r ->> 'ohne_ausgeblendetes')::boolean or (r ->> 'expires_at')::timestamptz <= now() + interval '1 hour' then
    raise exception 'FAIL: Link der Gründer:in: %', r;
  end if;
  insert into links values ('gruenderin', r ->> 'token');
end $$;
reset role;

-- Team mit Postrecht: Link ohne Ausgeblendetes
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f110-0000000000a2","role":"authenticated"}';
do $$ declare r jsonb; begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  r := public.create_card_share_link(null, '00000000-0000-4000-f110-0000000000e1');
  if not (r ->> 'ohne_ausgeblendetes')::boolean or (r ->> 'expires_at')::timestamptz > now() then
    raise exception 'FAIL: Link des Teams: %', r;
  end if;
  insert into links values ('team', r ->> 'token');
end $$;
reset role;

-- Mitglied ohne Postrecht und Fremde: kein Link
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f110-0000000000a3","role":"authenticated"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  begin
    perform public.create_card_share_link(null, '00000000-0000-4000-f110-0000000000e1');
    raise exception 'FAIL: Mitglied ohne Postrecht erzeugt einen Link';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f110-0000000000a4","role":"authenticated"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  begin
    perform public.create_card_share_link(null, '00000000-0000-4000-f110-0000000000e1');
    raise exception 'FAIL: Fremde erzeugen einen Link';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;

-- Gast mit dem Link des Teams: Karte ohne Ausgeblendetes, auch als erstes Gerät, kein Hinweis auf alten Link
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ declare t text; o jsonb; r jsonb; begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  select token into t from links where wer = 'team';
  o := public.card_link_open(t, repeat('2a', 32));
  if o ->> 'state' is distinct from 'ohne_ausgeblendetes' then raise exception 'FAIL: Link des Teams öffnen: %', o; end if;
  if public.showcase_card_fields('rahmenhaus', t, repeat('2a', 32)) is not null then raise exception 'FAIL: Link des Teams zeigt Ausgeblendetes'; end if;
  r := public.showcase_card_by_key('rahmenhaus', t);
  if r ->> 'name' is distinct from 'Rahmenhaus' or r ->> 'phone' is not null or r ->> 'email' is distinct from 'hallo@rahmen.test' then
    raise exception 'FAIL: Karte über den Link des Teams: %', r;
  end if;
  -- Link der Gründer:in: erstes Gerät sieht alles, zweites nicht
  select token into t from links where wer = 'gruenderin';
  if public.card_link_open(t, repeat('2b', 32)) ->> 'state' is distinct from 'alles' then raise exception 'FAIL: Link der Gründer:in, erstes Gerät'; end if;
  if public.showcase_card_fields('rahmenhaus', t, repeat('2b', 32)) ->> 'phone' is distinct from '030 111' then raise exception 'FAIL: erstes Gerät sieht Telefon nicht'; end if;
  if public.showcase_card_fields('rahmenhaus', t, repeat('2c', 32)) is not null then raise exception 'FAIL: zweites Gerät sieht Ausgeblendetes'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.card_share_links where ohne_ausgeblendetes and device_hash is not null) then
    raise exception 'FAIL: Link des Teams hat ein Gerät gebunden';
  end if;
end $$;

-- Gekoppelte Mail: Die Gründer:in blendet dieselbe Mail auf ihrer Personenkarte aus. A4 ist angenommene Follower:in.
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f110-0000000000a5','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f11e@test.local');
insert into public.team_cards (id, user_id, slug, name, role, email, phone, enabled, hidden) values
 ('00000000-0000-4000-f110-0000000000c1', '00000000-0000-4000-f110-0000000000a1', 'rahmenfrau', 'Rita Rahmen', 'Inhaberin',
  'hallo@rahmen.test', null, true, '{email}');
insert into public.showcase_guests (showcase_id, user_id, status) values
 ('00000000-0000-4000-f110-0000000000e1', '00000000-0000-4000-f110-0000000000a4', 'accepted');

-- Gast über den Link: Mail verborgen (Fund 5 bleibt)
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ declare t text; begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  select token into t from links where wer = 'team';
  if public.showcase_card_by_key('rahmenhaus', t) ->> 'email' is not null then raise exception 'FAIL: Gast sieht die gekoppelte Mail'; end if;
end $$;
reset role;
-- Angenommene Follower:in: sieht sie, der Schalter im Schaufenster gibt sie frei; Telefon bleibt ausgeblendet
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f110-0000000000a4","role":"authenticated"}';
do $$ declare r jsonb; begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  r := public.showcase_private('00000000-0000-4000-f110-0000000000e1');
  if r ->> 'email' is distinct from 'hallo@rahmen.test' then raise exception 'FAIL: Follower:in sieht die gekoppelte Mail nicht: %', r; end if;
  if r ->> 'phone' is not null then raise exception 'FAIL: Follower:in sieht das ausgeblendete Telefon'; end if;
  if public.showcase_founder_hidden('00000000-0000-4000-f110-0000000000e1') is not null then raise exception 'FAIL: Follower:in erfährt die Kopplung'; end if;
end $$;
reset role;
-- Angemeldet, aber nicht angenommen: nichts
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f110-0000000000a5","role":"authenticated"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-f110-0000000000e1') then return; end if;
  if public.showcase_private('00000000-0000-4000-f110-0000000000e1') ->> 'email' is not null then raise exception 'FAIL: Fremde sehen die gekoppelte Mail'; end if;
end $$;
reset role;
-- Team: erfährt die Kopplung für den Satz unter dem Feld
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f110-0000000000a2","role":"authenticated"}';
do $$ begin
  if public.showcase_founder_hidden('00000000-0000-4000-f110-0000000000e1') is distinct from array['email'] then
    raise exception 'FAIL: Kopplung fürs Team: %', public.showcase_founder_hidden('00000000-0000-4000-f110-0000000000e1');
  end if;
end $$;
reset role;

select 'etwas_exklusiver_rahmen: alles in Ordnung' as ergebnis;
rollback;
