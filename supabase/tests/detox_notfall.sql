-- Prüft Migration 20261230001000_detox_notfall: Gäste und angemeldete Konten sehen und ändern nichts, ein Gerät kann
-- nicht seine eigene Vertrauensperson sein. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into public.detox_devices (id, secret_hash) values
 ('00000000-0000-4000-d000-00000000000a', repeat('a', 64)),
 ('00000000-0000-4000-d000-00000000000b', repeat('b', 64));
insert into public.detox_trust (device, trusted) values ('00000000-0000-4000-d000-00000000000a', '00000000-0000-4000-d000-00000000000b');

do $$ begin
  begin
    insert into public.detox_trust (device, trusted) values ('00000000-0000-4000-d000-00000000000b', '00000000-0000-4000-d000-00000000000b');
    raise exception 'FAIL: eigenes Gerät als Vertrauensperson';
  exception when check_violation then null;
  end;
end $$;

set local role anon;
do $$ begin
  begin
    perform 1 from public.detox_devices;
    raise exception 'FAIL: Gast liest Geräte';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
do $$ begin
  begin
    insert into public.detox_releases (device, plan_name, via) values ('00000000-0000-4000-d000-00000000000a', 'x', 'mail');
    raise exception 'FAIL: Konto legt Bitte an';
  exception when insufficient_privilege then null;
  end;
end $$;

select 'detox_notfall: alles in Ordnung' as ergebnis;
rollback;
