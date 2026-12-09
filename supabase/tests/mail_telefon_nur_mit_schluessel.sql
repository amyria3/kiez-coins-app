-- Prüft „Mail und Telefon nur mit Schlüssel“ (Migration 20261208000100, Daria, 08.12.2026). Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e100-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','e1a@test.local'),
 ('00000000-0000-4000-e100-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','e1b@test.local');
insert into public.team_cards (id, user_id, slug, name, email, phone, enabled) values
 ('00000000-0000-4000-e100-0000000000c1', '00000000-0000-4000-e100-0000000000a1', 'maria-e1', 'Maria', 'm@test.local', '030 1', true);
insert into public.card_share_links (token, team_card_id, owner_id, expires_at) values
 (repeat('e1', 32), '00000000-0000-4000-e100-0000000000c1', '00000000-0000-4000-e100-0000000000a1', now() + interval '1 day');

do $$ begin
  if not (select hidden @> '{email,phone}' from public.team_cards where slug = 'maria-e1') then
    raise exception 'FAIL: Neue Karte zeigt Mail oder Telefon';
  end if;
end $$;

-- Gast im Web: nur mit Schlüssel (Link zur Digitalen Visitenkarte, QR-Code), dann alles. Ohne Schlüssel gibt es die
-- Karte seit Migration 20261209000300 gar nicht (nur per Link, Test karte_nur_per_link.sql).
update public.team_cards set hidden = '{}' where slug = 'maria-e1';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if public.public_team_card(repeat('e1', 32)) -> 'card' ->> 'email' is distinct from 'm@test.local' then
    raise exception 'FAIL: Schlüssel zeigt Mail nicht';
  end if;
end $$;
reset role;

-- Neue Schaufenster: Adresse, Mail, Telefon ausgeblendet, Suchmaschinen aus
do $$ begin
  if (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'showcases' and column_name = 'search_listing') <> 'false' then
    raise exception 'FAIL: Suchmaschinen bei neuen Schaufenstern an';
  end if;
  if not (select pfade @> '{/rpc/public_team_card}' from public.notaus where key = 'visitenkarte_oeffentlich') then
    raise exception 'FAIL: Notaus „Visitenkarten über ihren Link“ sperrt die Karte nicht';
  end if;
end $$;

select 'mail_telefon_nur_mit_schluessel: alles in Ordnung' as ergebnis;
rollback;
