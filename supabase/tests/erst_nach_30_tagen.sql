-- Prüft „Suchmaschinen erst nach 30 Tagen“ (Migration 20261207000200, Daria, 07.12.2026): Eine Karte, die kurz
-- öffentlich war, darf nie in den Index. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-d300-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d30@test.local');
insert into public.team_cards (id, user_id, slug, name, email, enabled) values
 ('30303030-3030-4030-a030-303030303030','00000000-0000-4000-d300-00000000000a','dreissig','Dreißig','d@test.local', true);

do $$ declare v timestamptz; begin
  select public_since into v from public.team_cards where slug = 'dreissig';
  if v is null then raise exception 'FAIL: Eingeschaltete Karte ohne Zeitpunkt'; end if;
  if public.public_index_erlaubt('karte', 'dreissig') then raise exception 'FAIL: Neue Karte sofort im Index'; end if;
  if exists (select 1 from public.public_person_card_slugs() where slug = 'dreissig') then
    raise exception 'FAIL: Neue Karte in der Sitemap';
  end if;
end $$;

-- 31 Tage öffentlich: Index erlaubt
update public.team_cards set public_since = now() - interval '31 days' where slug = 'dreissig';
do $$ begin
  if not public.public_index_erlaubt('karte', 'dreissig') then raise exception 'FAIL: Nach 31 Tagen nicht im Index'; end if;
  if not exists (select 1 from public.public_person_card_slugs() where slug = 'dreissig') then
    raise exception 'FAIL: Nach 31 Tagen nicht in der Sitemap';
  end if;
end $$;

-- Aus und wieder an: die 30 Tage beginnen von vorn
update public.team_cards set enabled = false where slug = 'dreissig';
do $$ begin
  if (select public_since from public.team_cards where slug = 'dreissig') is not null then
    raise exception 'FAIL: Ausgeschaltete Karte behält den Zeitpunkt';
  end if;
end $$;
update public.team_cards set enabled = true where slug = 'dreissig';
do $$ begin
  if public.public_index_erlaubt('karte', 'dreissig') then raise exception 'FAIL: Wieder eingeschaltet sofort im Index'; end if;
  if (select public_since from public.team_cards where slug = 'dreissig') < now() - interval '1 minute' then
    raise exception 'FAIL: Wieder eingeschaltet mit altem Zeitpunkt';
  end if;
end $$;

-- Unbekannte Art oder Seite: nie
do $$ begin
  if public.public_index_erlaubt('irgendwas', 'dreissig') or public.public_index_erlaubt('karte', 'gibtsnicht') then
    raise exception 'FAIL: Unbekanntes im Index erlaubt';
  end if;
  if not has_function_privilege('anon', 'public.public_index_erlaubt(text, text)', 'execute') then
    raise exception 'FAIL: Website darf nicht fragen';
  end if;
end $$;

select 'erst_nach_30_tagen: alles in Ordnung' as ergebnis;
rollback;
