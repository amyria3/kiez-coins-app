-- Prüft den Schalter „Für Mitglieder der Gruppe ‹Name› ausblenden“ (Migration 20261207000800, Daria, 07.12.2026).
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-d800-00000000008a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d8a@test.local'),
 ('00000000-0000-4000-d800-00000000008b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d8b@test.local'),
 ('00000000-0000-4000-d800-00000000008c','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d8c@test.local'),
 ('00000000-0000-4000-d800-00000000008f','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d8f@test.local');
insert into public.groups (id, name, founder_id, invite_code, visibility) values
 ('00000000-0000-4000-d800-00000000008d', 'Auentee', '00000000-0000-4000-d800-00000000008a', 'AUEGRP', 'invite');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-d800-00000000008d', '00000000-0000-4000-d800-00000000008a', 'founder'),
 ('00000000-0000-4000-d800-00000000008d', '00000000-0000-4000-d800-00000000008b', 'member'),
 ('00000000-0000-4000-d800-00000000008d', '00000000-0000-4000-d800-00000000008c', 'member') on conflict do nothing;
insert into public.showcases (id, group_id, name, slug, visibility)
values ('00000000-0000-4000-d800-00000000008e', '00000000-0000-4000-d800-00000000008d', 'Auentee', 'auentee-grp', 'invite');
update public.team_cards set email = 'd@test.local', hidden = array['email'], enabled = true, slug = 'daria-grp', name = 'Daria'
 where showcase_id = '00000000-0000-4000-d800-00000000008e' and user_id = '00000000-0000-4000-d800-00000000008b';
insert into public.team_cards (showcase_id, user_id, slug, name, email, hidden, enabled)
select '00000000-0000-4000-d800-00000000008e', '00000000-0000-4000-d800-00000000008b', 'daria-grp', 'Daria', 'd@test.local', array['email'], true
 where not exists (select 1 from public.team_cards where showcase_id = '00000000-0000-4000-d800-00000000008e' and user_id = '00000000-0000-4000-d800-00000000008b');

-- Seit Migration 20261209000300 (nur per Link) öffnet niemand die Karte über ihren Kurznamen; der Schalter wird
-- trotzdem sauber gespeichert
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-d800-00000000008b","role":"authenticated"}';
select public.set_person_card_group_shown((select id from public.team_cards where slug = 'daria-grp'), array['email', 'phone']);
do $$ begin
  if (select group_shown from public.team_cards where slug = 'daria-grp') <> array['email'] then
    raise exception 'FAIL: nicht ausgeblendetes Telefon steht in group_shown';
  end if;
end $$;
reset role;
-- Wird die Mail öffentlich, fällt sie aus group_shown
update public.team_cards set hidden = '{}' where slug = 'daria-grp';
do $$ begin
  if (select group_shown from public.team_cards where slug = 'daria-grp') <> '{}' then raise exception 'FAIL: group_shown bleibt stehen'; end if;
end $$;

select 'karte_fuer_gruppe: alles in Ordnung' as ergebnis;
rollback;
