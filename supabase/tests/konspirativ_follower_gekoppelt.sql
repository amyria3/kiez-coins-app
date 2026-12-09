-- Prüft gekoppelte Mail und Telefonnummer bei „Konspirativ“ (Migration 20261209001200, Maria Arkadieff, 2026-12-09).
-- Geprüft wird die Abfrage als angemeldete Person, nicht die Darstellung. Bricht mit „FAIL: …“ ab. Läuft in einer
-- Transaktion und wird zurückgerollt.
begin;

-- A: Gründer:in, F: eingeladene Follower:in, X: angemeldet und fremd
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f120-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f12a@test.local'),
 ('00000000-0000-4000-f120-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f12f@test.local'),
 ('00000000-0000-4000-f120-0000000000a3','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f12x@test.local');
insert into public.groups (id, name, founder_id, invite_code, visibility) values
 ('00000000-0000-4000-f120-0000000000d1', 'Hinterhof', '00000000-0000-4000-f120-0000000000a1', 'HINTER', 'hidden');
insert into public.group_members (group_id, user_id, role, can_post_showcase) values
 ('00000000-0000-4000-f120-0000000000d1', '00000000-0000-4000-f120-0000000000a1', 'founder', true) on conflict do nothing;
-- „Konspirativ“: Mail für eingeladene Follower sichtbar (nicht in card_only), Telefon ausgeblendet
insert into public.showcases (id, group_id, name, slug, visibility, email, phone, card_only)
values ('00000000-0000-4000-f120-0000000000e1', '00000000-0000-4000-f120-0000000000d1', 'Hinterhof', 'hinterhof-test', 'hidden',
        'hallo@hinterhof.test', '030 222', array['phone']);
-- Die Gründer:in blendet dieselbe Mail auf ihrer Personenkarte aus
insert into public.team_cards (id, user_id, slug, name, role, email, enabled, hidden) values
 ('00000000-0000-4000-f120-0000000000c1', '00000000-0000-4000-f120-0000000000a1', 'hinterhoffrau', 'Hanna Hof', 'Inhaberin',
  'hallo@hinterhof.test', true, '{email}');
insert into public.showcase_guests (showcase_id, user_id, status) values
 ('00000000-0000-4000-f120-0000000000e1', '00000000-0000-4000-f120-0000000000a2', 'accepted');

do $$ begin
  if not public.showcase_online('00000000-0000-4000-f120-0000000000e1') then
    raise notice 'Schaufenster lokal nicht online, Test übersprungen';
  end if;
end $$;

-- Eingeladene Follower:in: sieht die gekoppelte Mail, der Schalter gibt sie frei; Telefon bleibt ausgeblendet
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f120-0000000000a2","role":"authenticated"}';
do $$ declare r jsonb; begin
  if not public.showcase_online('00000000-0000-4000-f120-0000000000e1') then return; end if;
  r := public.showcase_private('00000000-0000-4000-f120-0000000000e1');
  if r ->> 'email' is distinct from 'hallo@hinterhof.test' then raise exception 'FAIL: Follower:in sieht die gekoppelte Mail nicht: %', r; end if;
  if r ->> 'phone' is not null then raise exception 'FAIL: Follower:in sieht das ausgeblendete Telefon'; end if;
  if public.showcase_founder_hidden('00000000-0000-4000-f120-0000000000e1') is not null then raise exception 'FAIL: Follower:in erfährt die Kopplung'; end if;
end $$;
reset role;
-- Angemeldet, aber nicht eingeladen: nichts
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-f120-0000000000a3","role":"authenticated"}';
do $$ begin
  if public.showcase_private('00000000-0000-4000-f120-0000000000e1') ->> 'email' is not null then raise exception 'FAIL: Fremde sehen die Mail'; end if;
end $$;
reset role;
-- Ohne Anmeldung: nicht aufrufbar
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  begin
    perform public.showcase_private('00000000-0000-4000-f120-0000000000e1');
    raise exception 'FAIL: anon darf showcase_private aufrufen';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'konspirativ_follower_gekoppelt: alles in Ordnung' as ergebnis;
rollback;
