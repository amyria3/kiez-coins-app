-- Prüft, was Mitglieder der Gruppe von einer Karte mit Bezug sehen (Migrationen 20261207000800 und 20261209000500:
-- alles, wie beim Schaufenster, Maria, 09.12.2026).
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

update public.team_cards set phone = '0170 1', hidden = array['email', 'phone'], links = array['https://offen.example', 'https://privat.example'],
  hidden_links = array['https://privat.example'] where slug = 'daria-grp';

-- Seit Migration 20261209000500 (Maria, 09.12.2026): Mitglieder der Gruppe sehen alles, was auf der Karte steht, wie
-- beim Schaufenster, auch Ausgeblendetes; einen Schalter dafür gibt es nicht mehr
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-d800-00000000008c","role":"authenticated"}';
do $$ declare r jsonb := public.group_member_cards('00000000-0000-4000-d800-00000000008b'); begin
  if r -> 0 ->> 'email' is distinct from 'd@test.local' or r -> 0 ->> 'phone' is distinct from '0170 1' then raise exception 'FAIL: Mitglied sieht Mail oder Telefon nicht: %', r; end if;
  if jsonb_array_length(r -> 0 -> 'links') <> 2 then raise exception 'FAIL: Mitglied sieht ausgeblendete Links nicht'; end if;
end $$;
reset role;
-- Ein alter Stand des Schalters ändert daran nichts
update public.team_cards set group_shown = '{}' where slug = 'daria-grp';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-d800-00000000008a","role":"authenticated"}';
do $$ begin
  if public.group_member_cards('00000000-0000-4000-d800-00000000008b') -> 0 ->> 'email' is distinct from 'd@test.local' then raise exception 'FAIL: Gründer:in sieht die Mail nicht'; end if;
end $$;
reset role;

-- Fremde sehen nichts
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-d800-00000000008f","role":"authenticated"}';
do $$ begin
  if public.group_member_cards('00000000-0000-4000-d800-00000000008b') <> '[]'::jsonb then raise exception 'FAIL: Fremde sehen die Karte'; end if;
end $$;
reset role;

-- Schaufenster konspirativ: Die Karte gibt es für niemanden, auch nicht für die Person und die Mitglieder; die Daten
-- bleiben (Maria, 09.12.2026: „In beiden Fällen darf es die Digitale Visitenkarte ja nicht geben“)
update public.showcases set visibility = 'hidden' where id = '00000000-0000-4000-d800-00000000008e';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-d800-00000000008c","role":"authenticated"}';
do $$ begin
  if public.group_member_cards('00000000-0000-4000-d800-00000000008b') <> '[]'::jsonb then raise exception 'FAIL: Karte mit konspirativem Schaufenster im Profil'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-d800-00000000008b","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.team_cards where slug = 'daria-grp') then raise exception 'FAIL: Karte mit konspirativem Schaufenster für die Person sichtbar'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.team_cards where slug = 'daria-grp') then raise exception 'FAIL: Daten der Karte gelöscht'; end if;
end $$;
-- Neu anlegen geht dort nicht
do $$ begin
  begin
    insert into public.team_cards (user_id, group_id, slug, name) values
      ('00000000-0000-4000-d800-00000000008c', '00000000-0000-4000-d800-00000000008d', 'neu-grp', 'Neu');
    raise exception 'FAIL: Karte zu Gruppe mit konspirativem Schaufenster angelegt';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
update public.showcases set visibility = 'invite' where id = '00000000-0000-4000-d800-00000000008e';

select 'karte_fuer_gruppe: alles in Ordnung' as ergebnis;
rollback;
