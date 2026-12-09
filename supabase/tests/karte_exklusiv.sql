-- Prüft die Karte bei „Etwas exklusiver“ (Migration 20261207000500, Daria, 07.12.2026: Link und QR zeigen 24 Std.
-- alles). Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-d500-00000000005a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d50@test.local');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-d500-00000000005b', 'Auentee', '00000000-0000-4000-d500-00000000005a', 'AUEXKL');
insert into public.showcases (id, group_id, name, slug, visibility, phone, card_only, card_enabled)
values ('00000000-0000-4000-d500-00000000005c', '00000000-0000-4000-d500-00000000005b', 'Auentee', 'auentee-exkl', 'invite',
        '030 555', array['phone'], true);
insert into public.card_share_links (token, showcase_id, owner_id, expires_at) values
 (repeat('a', 64), '00000000-0000-4000-d500-00000000005c', '00000000-0000-4000-d500-00000000005a', now() + interval '24 hours'),
 (repeat('b', 64), '00000000-0000-4000-d500-00000000005c', '00000000-0000-4000-d500-00000000005a', now() - interval '1 minute');

do $$ begin
  if not public.showcase_online('00000000-0000-4000-d500-00000000005c') then
    raise notice 'Schaufenster lokal nicht online, Test übersprungen';
    return;
  end if;
  if public.public_showcase('auentee-exkl') is not null then raise exception 'FAIL: Fremde sehen das Schaufenster'; end if;
  if public.showcase_card_by_key('auentee-exkl', repeat('a', 64)) ->> 'name' is distinct from 'Auentee' then
    raise exception 'FAIL: Karte mit Schlüssel fehlt';
  end if;
  if public.showcase_card_by_key('auentee-exkl', repeat('a', 64)) ->> 'phone' is not null then
    raise exception 'FAIL: Rahmen enthält Ausgeblendetes';
  end if;
  -- Erstes Gerät (Migration 20261209000900)
  perform public.card_link_open(repeat('a', 64), repeat('d5', 32));
  if public.showcase_card_fields('auentee-exkl', repeat('a', 64), repeat('d5', 32)) ->> 'phone' is distinct from '030 555' then
    raise exception 'FAIL: Schlüssel zeigt das ausgeblendete Telefon nicht';
  end if;
  -- Nach den 2 Stunden (Migration 20261209000500): die Karte ja, Ausgeblendetes nicht
  if public.showcase_card_by_key('auentee-exkl', repeat('b', 64)) ->> 'name' is distinct from 'Auentee' then
    raise exception 'FAIL: älterer Link zeigt die Karte nicht';
  end if;
  if public.showcase_card_by_key('auentee-exkl', repeat('b', 64)) ->> 'phone' is not null
     or public.showcase_card_fields('auentee-exkl', repeat('b', 64)) is not null then
    raise exception 'FAIL: älterer Link zeigt Ausgeblendetes';
  end if;
  if public.showcase_card_by_key('auentee-exkl', repeat('c', 64)) is not null then raise exception 'FAIL: unbekannter Link zeigt etwas'; end if;
end $$;

update public.showcases set visibility = 'hidden' where slug = 'auentee-exkl';
do $$ begin
  if public.showcase_card_by_key('auentee-exkl', repeat('a', 64)) is not null then
    raise exception 'FAIL: Karte bei „Konspirativ“';
  end if;
end $$;

select 'karte_exklusiv: alles in Ordnung' as ergebnis;
rollback;
