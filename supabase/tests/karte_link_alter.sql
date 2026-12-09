-- Prüft card_link_fresh (Migration 20261209000700, Maria Arkadieff, 09.12.2026). Bricht mit „FAIL: …“ ab.
begin;
insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f700-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','f7a@test.local');
insert into public.team_cards (id, user_id, slug, name, enabled, card_key) values
 ('00000000-0000-4000-f700-0000000000c1', '00000000-0000-4000-f700-0000000000a1', 'alter-link', 'Alter Link', true, 'f7f7f7f7f7f7f7f7');
insert into public.card_share_links (token, team_card_id, owner_id, expires_at) values
 (repeat('f7', 32), '00000000-0000-4000-f700-0000000000c1', '00000000-0000-4000-f700-0000000000a1', now() + interval '1 hour'),
 (repeat('7f', 32), '00000000-0000-4000-f700-0000000000c1', '00000000-0000-4000-f700-0000000000a1', now() - interval '1 minute');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if public.card_link_fresh(repeat('f7', 32)) is distinct from true then raise exception 'FAIL: frischer Link gilt als alt'; end if;
  if public.card_link_fresh(repeat('7f', 32)) is distinct from false then raise exception 'FAIL: alter Link gilt als frisch'; end if;
  if public.card_link_fresh(repeat('ab', 32)) is not null then raise exception 'FAIL: unbekannter Link liefert etwas'; end if;
  if public.card_link_fresh('f7f7f7f7f7f7f7f7') is not null then raise exception 'FAIL: 16-stelliger Schlüssel liefert etwas'; end if;
end $$;
reset role;
select 'karte_link_alter: alles in Ordnung' as ergebnis;
rollback;
