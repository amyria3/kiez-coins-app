-- Prüft Mitteilungen je App (Migration 20261228000100_push_je_app, Maria Arkadieff, 2026-12-28): Alte Aufrufe mit
-- vier Werten landen bei KiezCoins, die Kalender-App trägt sich mit `p_app` ein, Unbekanntes wird abgelehnt.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e200-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pa@test.local');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000a","role":"authenticated"}';

-- Alter Build: vier Werte, per Namen wie supabase-js
select public.save_push_subscription(p_kind => 'expo', p_endpoint => 'ExponentPushToken[alt]', p_p256dh => null, p_auth => null);
-- Kalender-App
select public.save_push_subscription(p_kind => 'expo', p_endpoint => 'ExponentPushToken[kal]', p_p256dh => null, p_auth => null, p_app => 'kalender');

reset role;
do $$ begin
  if (select app from public.push_subscriptions where endpoint = 'ExponentPushToken[alt]') is distinct from 'kiezcoins' then
    raise exception 'FAIL: Aufruf ohne App nicht bei KiezCoins';
  end if;
  if (select app from public.push_subscriptions where endpoint = 'ExponentPushToken[kal]') is distinct from 'kalender' then
    raise exception 'FAIL: Kalender-App nicht eingetragen';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000a","role":"authenticated"}';
do $$ begin
  perform public.save_push_subscription(p_kind => 'expo', p_endpoint => 'x', p_p256dh => null, p_auth => null, p_app => 'andere');
  raise exception 'FAIL: Unbekannte App angenommen';
exception when raise_exception then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;

select 'push_je_app: alles in Ordnung' as ergebnis;
rollback;
