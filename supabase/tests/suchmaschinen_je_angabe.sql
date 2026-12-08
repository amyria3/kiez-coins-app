-- Prüft „30 Tage je Angabe“ (Migration 20261207000300, Daria, 07.12.2026): Jede Angabe hat ihre eigene Uhr. Bricht
-- mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt; now() steht darin still, deshalb werden Uhren
-- von Hand zurückgestellt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-d300-00000000003a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d33@test.local');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-d300-00000000003b', 'Auentee', '00000000-0000-4000-d300-00000000003a', 'AUENTE');
insert into public.showcases (id, group_id, name, slug, visibility, address, phone, email, links, card_only, search_listing)
values ('00000000-0000-4000-d300-00000000003c', '00000000-0000-4000-d300-00000000003b', 'Auentee', 'auentee-test', 'public',
        'Auenstraße 1', '030 123', 'tee@test.local', array['https://auentee.test'], array['email'], true);

-- Neu: Adresse, Telefon, Link und „Bei Google“ haben eine Uhr, die ausgeblendete Mail nicht
do $$ declare u jsonb; begin
  select index_since into u from public.showcases where slug = 'auentee-test';
  if not (u ? 'address' and u ? 'phone' and u ? 'google' and u ? 'link:https://auentee.test') then
    raise exception 'FAIL: Uhren fehlen: %', u;
  end if;
  if u ? 'email' then raise exception 'FAIL: Ausgeblendete Mail hat eine Uhr'; end if;
  if cardinality(public.public_index_angaben('schaufenster', 'auentee-test')) > 0 then
    raise exception 'FAIL: Neue Angaben sofort für Suchmaschinen';
  end if;
end $$;

-- 31 Tage später: alles reif
update public.showcases set public_since = now() - interval '31 days' where slug = 'auentee-test';
update public.showcases s set index_since = (select jsonb_object_agg(k, now() - interval '31 days') from jsonb_object_keys(s.index_since) k)
 where slug = 'auentee-test';
do $$ begin
  if public.public_index_angaben('schaufenster', 'auentee-test') <> array['address', 'link:https://auentee.test', 'phone'] then
    raise exception 'FAIL: Nach 31 Tagen: %', public.public_index_angaben('schaufenster', 'auentee-test');
  end if;
  if public.showcase_online('00000000-0000-4000-d300-00000000003c') and not public.public_index_erlaubt('schaufenster', 'auentee-test') then
    raise exception 'FAIL: Seite nach 31 Tagen nicht im Index';
  end if;
end $$;

-- Telefon ausblenden: Uhr weg. Wieder zeigen: Uhr von vorn. Die Seite bleibt im Index, die Adresse auch.
update public.showcases set card_only = array['email', 'phone'] where slug = 'auentee-test';
do $$ begin
  if (select index_since ? 'phone' from public.showcases where slug = 'auentee-test') then raise exception 'FAIL: Verstecktes Telefon behält Uhr'; end if;
end $$;
update public.showcases set card_only = array['email'] where slug = 'auentee-test';
do $$ begin
  if 'phone' = any (public.public_index_angaben('schaufenster', 'auentee-test')) then raise exception 'FAIL: Wieder gezeigtes Telefon sofort reif'; end if;
  if not 'address' = any (public.public_index_angaben('schaufenster', 'auentee-test')) then raise exception 'FAIL: Adresse fiel mit raus'; end if;
  if (select public_since from public.showcases where slug = 'auentee-test') > now() - interval '30 days' then
    raise exception 'FAIL: Seite fiel aus dem Index';
  end if;
end $$;

-- Neue Adresse: Uhr von vorn
update public.showcases set address = 'Teeweg 2' where slug = 'auentee-test';
do $$ begin
  if 'address' = any (public.public_index_angaben('schaufenster', 'auentee-test')) then raise exception 'FAIL: Neue Adresse sofort reif'; end if;
end $$;

-- Nicht mehr „Demokratisch“: alle Uhren weg
update public.showcases set visibility = 'invite' where slug = 'auentee-test';
do $$ begin
  if (select index_since - 'google' from public.showcases where slug = 'auentee-test') <> '{}'::jsonb
     or (select index_since ? 'google' from public.showcases where slug = 'auentee-test') then
    raise exception 'FAIL: Uhren bleiben ohne „Demokratisch“: %', (select index_since from public.showcases where slug = 'auentee-test');
  end if;
  if not has_function_privilege('anon', 'public.public_index_angaben(text, text)', 'execute') then
    raise exception 'FAIL: Website darf nicht fragen';
  end if;
end $$;

-- Karte: Link mit Uhr, ausgeblendeter Link ohne
insert into public.team_cards (id, user_id, slug, name, links, hidden_links, enabled) values
 ('33333333-3333-4333-a333-333333333333','00000000-0000-4000-d300-00000000003a','simon-test','Simon',
  array['https://a.test', 'https://b.test'], array['https://b.test'], true);
do $$ declare u jsonb; begin
  select index_since into u from public.team_cards where slug = 'simon-test';
  if not (u ? 'link:https://a.test') or u ? 'link:https://b.test' then raise exception 'FAIL: Karten-Uhren: %', u; end if;
end $$;

-- Nachtrag: Uhren starten für vorhandene Zeilen (Migration 20261207000400)
update public.team_cards set index_since = '{}'::jsonb where slug = 'simon-test';
update public.team_cards set index_since = '{}'::jsonb, enabled = enabled where slug = 'simon-test';
do $$ begin
  if not (select index_since ? 'link:https://a.test' from public.team_cards where slug = 'simon-test') then
    raise exception 'FAIL: Nachtrag startet keine Uhren';
  end if;
end $$;

select 'suchmaschinen_je_angabe: alles in Ordnung' as ergebnis;
rollback;
