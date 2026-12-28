-- Prüft Mitteilungen je App (Migration 20261229000300, 2026-12-28): ältere Anmeldung bleibt KiezCoins, der Kalender
-- meldet sich mit app = 'kalender' an, Web-Push bleibt KiezCoins, ein zweites Konto auf dem Gerät bekommt eine eigene Zeile.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e500-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pa@test.local'),
 ('00000000-0000-4000-e500-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pb@test.local');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e500-00000000000a","role":"authenticated"}';
select public.save_push_subscription('expo', 'ExponentPushToken[alt]', null, null);
select public.save_push_subscription('expo', 'ExponentPushToken[kal]', null, null, 'kalender');
select public.save_push_subscription('web', 'https://push.example/web1', 'k', 'a', 'kalender');
select public.save_push_subscription('expo', 'ExponentPushToken[kal]', null, null, 'kalender');

do $$ begin
  if (select app from public.push_subscriptions where endpoint = 'ExponentPushToken[alt]') <> 'kiezcoins' then
    raise exception 'FAIL: alte Anmeldung ist nicht KiezCoins';
  end if;
  if (select app from public.push_subscriptions where endpoint = 'ExponentPushToken[kal]') <> 'kalender' then
    raise exception 'FAIL: Kalender-Gerät ist nicht kalender';
  end if;
  if (select app from public.push_subscriptions where endpoint = 'https://push.example/web1') <> 'kiezcoins' then
    raise exception 'FAIL: Web-Push wird kalender';
  end if;
  if (select count(*) from public.push_subscriptions where endpoint = 'ExponentPushToken[kal]') <> 1 then
    raise exception 'FAIL: zweimal angemeldet';
  end if;
  begin
    perform public.save_push_subscription('expo', 'ExponentPushToken[x]', null, null, 'detox');
    raise exception 'FAIL: unbekannte App angenommen';
  exception when sqlstate 'P0001' then null;
  end;
end $$;

-- Zweites Konto auf demselben Gerät (Migration 20261130000200): eigene Zeile, die von A bleibt
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e500-00000000000b","role":"authenticated"}';
select public.save_push_subscription('expo', 'ExponentPushToken[kal]', null, null, 'kalender');
do $$ begin
  if (select count(*) from public.push_subscriptions where endpoint = 'ExponentPushToken[kal]') <> 1 then
    raise exception 'FAIL: B sieht seine Zeile nicht oder die von A';
  end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.push_subscriptions where endpoint = 'ExponentPushToken[kal]' and app = 'kalender') <> 2 then
    raise exception 'FAIL: nicht je Konto eine Kalender-Zeile';
  end if;
end $$;

set local role anon;
do $$ begin
  begin
    perform public.save_push_subscription('expo', 'ExponentPushToken[y]', null, null, 'kalender');
    raise exception 'FAIL: anon darf anmelden';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;
