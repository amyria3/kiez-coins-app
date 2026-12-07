-- Prüft: Ausgeblendetes eines Schaufensters sieht auf jeder Stufe nur die Gruppe, nie Follower des Schaufensters
-- (Migration 20261207000700, Daria, 07.12.2026). Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion, wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-d700-00000000007a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d7a@test.local'),
 ('00000000-0000-4000-d700-00000000007b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d7b@test.local');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-d700-00000000007c', 'Auentee', '00000000-0000-4000-d700-00000000007a', 'AUENUR');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-d700-00000000007c', '00000000-0000-4000-d700-00000000007a', 'founder') on conflict do nothing;
insert into public.showcases (id, group_id, name, slug, visibility, phone, address, card_only)
values ('00000000-0000-4000-d700-00000000007d', '00000000-0000-4000-d700-00000000007c', 'Auentee', 'auentee-nur', 'hidden',
        '030 777', 'Auenstraße 1', array['phone']);
insert into public.showcase_guests (showcase_id, user_id, status) values
 ('00000000-0000-4000-d700-00000000007d', '00000000-0000-4000-d700-00000000007b', 'accepted');

set local role authenticated;
do $$
declare lv text;
begin
  foreach lv in array array['hidden', 'invite'] loop
    reset role;
    update public.showcases set visibility = lv where id = '00000000-0000-4000-d700-00000000007d';
    set local role authenticated;
    -- Follower des Schaufensters (angenommen bzw. eingeladen): Adresse ja, ausgeblendetes Telefon nein
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-d700-00000000007b","role":"authenticated"}', true);
    if public.showcase_private('00000000-0000-4000-d700-00000000007d') ->> 'phone' is not null then
      raise exception 'FAIL: Follower des Schaufensters sieht ausgeblendetes Telefon (%)', lv;
    end if;
    if public.showcase_private('00000000-0000-4000-d700-00000000007d') ->> 'address' is distinct from 'Auenstraße 1' then
      raise exception 'FAIL: Follower des Schaufensters sieht die nicht ausgeblendete Adresse nicht (%)', lv;
    end if;
    -- Mitglied der Gruppe: sieht alles
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-d700-00000000007a","role":"authenticated"}', true);
    if public.showcase_private('00000000-0000-4000-d700-00000000007d') ->> 'phone' is distinct from '030 777' then
      raise exception 'FAIL: Mitglied der Gruppe sieht das ausgeblendete Telefon nicht (%)', lv;
    end if;
  end loop;
end $$;

select 'ausgeblendet_nur_gruppe: alles in Ordnung' as ergebnis;
rollback;
