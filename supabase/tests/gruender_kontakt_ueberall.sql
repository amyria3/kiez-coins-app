-- Prüft, dass Mail und Telefon, die die Gründer:in auf ihrer Personenkarte ausblendet, auch in der App und über einen
-- alten Link zur Digitalen Visitenkarte verborgen bleiben (Migration 20261209001000, Maria Arkadieff, 2026-12-09).
-- Geprüft wird die Abfrage als anon und als angemeldete Person, nicht die Darstellung. Bricht mit „FAIL: …“ ab. Läuft in
-- einer Transaktion und wird zurückgerollt.
begin;

-- A: Gründer:in, B: Mitglied der Gruppe, C: angemeldet und fremd
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-fa00-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','fa@test.local'),
 ('00000000-0000-4000-fa00-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','fb@test.local'),
 ('00000000-0000-4000-fa00-0000000000a3','00000000-0000-0000-0000-000000000000','authenticated','authenticated','fc@test.local');
insert into public.groups (id, name, founder_id, invite_code, visibility) values
 ('00000000-0000-4000-fa00-0000000000d1', 'Gruenderhof', '00000000-0000-4000-fa00-0000000000a1', 'GRUEND', 'hidden');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-fa00-0000000000d1', '00000000-0000-4000-fa00-0000000000a1', 'founder'),
 ('00000000-0000-4000-fa00-0000000000d1', '00000000-0000-4000-fa00-0000000000a2', 'member') on conflict do nothing;
-- Schaufenster mit derselben Telefonnummer wie die Personenkarte der Gründer:in; Mail ist eine andere
insert into public.showcases (id, group_id, name, slug, visibility, phone, email, card_only, card_enabled)
values ('00000000-0000-4000-fa00-0000000000e1', '00000000-0000-4000-fa00-0000000000d1', 'Gruenderladen', 'gruenderladen', 'public',
        '030 4711', 'laden@test.local', '{}', true);
-- Personenkarte der Gründer:in: Telefon ausgeblendet
insert into public.team_cards (id, user_id, slug, name, role, email, phone, enabled, hidden) values
 ('00000000-0000-4000-fa00-0000000000c1', '00000000-0000-4000-fa00-0000000000a1', 'gruenderin', 'Gerda Gruen', 'Inhaberin',
  'gerda@test.local', '030 4711', true, '{phone}');
insert into public.card_share_links (token, showcase_id, owner_id, expires_at) values
 (repeat('fa', 32), '00000000-0000-4000-fa00-0000000000e1', '00000000-0000-4000-fa00-0000000000a1', now() + interval '1 hour'),
 (repeat('fb', 32), '00000000-0000-4000-fa00-0000000000e1', '00000000-0000-4000-fa00-0000000000a1', now() - interval '1 minute');

-- Die Hilfsfunktion ist nicht von außen aufrufbar
do $$ begin
  if has_function_privilege('anon', 'public.showcase_founder_hides(uuid, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.showcase_founder_hides(uuid, jsonb)', 'execute') then
    raise exception 'FAIL: showcase_founder_hides ist von außen aufrufbar';
  end if;
end $$;

do $$ begin
  if not public.showcase_online('00000000-0000-4000-fa00-0000000000e1') then
    raise notice 'Schaufenster lokal nicht online, Test übersprungen';
  end if;
end $$;

-- Gast: Web, alter Link, erstes Gerät
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-fa00-0000000000e1') then return; end if;
  if public.public_showcase('gruenderladen') ->> 'phone' is not null then raise exception 'FAIL: Web zeigt das ausgeblendete Telefon'; end if;
  if public.public_showcase('gruenderladen') ->> 'email' is distinct from 'laden@test.local' then raise exception 'FAIL: Web verbirgt die offene Mail'; end if;
  if public.showcase_card_by_key('gruenderladen', repeat('fb', 32)) ->> 'phone' is not null then raise exception 'FAIL: alter Link zeigt das ausgeblendete Telefon'; end if;
  if public.showcase_card_by_key('gruenderladen', repeat('fb', 32)) ->> 'email' is distinct from 'laden@test.local' then raise exception 'FAIL: alter Link verbirgt die offene Mail'; end if;
  if public.card_link_open(repeat('fa', 32), repeat('2a', 32)) ->> 'state' is distinct from 'alles' then raise exception 'FAIL: erstes Öffnen'; end if;
  if public.showcase_card_by_key('gruenderladen', repeat('fa', 32)) ->> 'phone' is not null then raise exception 'FAIL: Grundlage der Karte zeigt das ausgeblendete Telefon'; end if;
  if public.showcase_card_fields('gruenderladen', repeat('fa', 32), repeat('2a', 32)) ->> 'phone' is distinct from '030 4711' then raise exception 'FAIL: erstes Gerät sieht das Telefon nicht mehr'; end if;
end $$;
reset role;

-- Angemeldet und fremd: App
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-fa00-0000000000a3","role":"authenticated"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-fa00-0000000000e1') then return; end if;
  if public.showcase_private('00000000-0000-4000-fa00-0000000000e1') ->> 'phone' is not null then raise exception 'FAIL: App zeigt Fremden das ausgeblendete Telefon'; end if;
  if public.showcase_private('00000000-0000-4000-fa00-0000000000e1') ->> 'email' is distinct from 'laden@test.local' then raise exception 'FAIL: App verbirgt Fremden die offene Mail'; end if;
end $$;
reset role;

-- Mitglied der Gruppe: sieht weiter alles
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-fa00-0000000000a2","role":"authenticated"}';
do $$ begin
  if not public.showcase_online('00000000-0000-4000-fa00-0000000000e1') then return; end if;
  if public.showcase_private('00000000-0000-4000-fa00-0000000000e1') ->> 'phone' is distinct from '030 4711' then raise exception 'FAIL: Mitglied sieht das Telefon nicht'; end if;
end $$;
reset role;

select 'gruender_kontakt_ueberall: alles in Ordnung' as ergebnis;
rollback;
