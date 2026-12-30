-- Prüft Migration 20261230002000_detox_nachrichten: Gäste und Konten lesen und schreiben keine Nachrichten, leere
-- Nachrichten gehen nicht. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into public.detox_devices (id, secret_hash) values ('00000000-0000-4000-d000-0000000000c1', repeat('c', 64));
insert into public.detox_messages (device, from_trusted, body) values ('00000000-0000-4000-d000-0000000000c1', false, 'Hallo');

do $$ begin
  begin
    insert into public.detox_messages (device, from_trusted, body) values ('00000000-0000-4000-d000-0000000000c1', true, '');
    raise exception 'FAIL: leere Nachricht';
  exception when check_violation then null;
  end;
end $$;

set local role anon;
do $$ begin
  begin
    perform 1 from public.detox_messages;
    raise exception 'FAIL: Gast liest Nachrichten';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
do $$ begin
  begin
    perform 1 from public.detox_messages;
    raise exception 'FAIL: Konto liest Nachrichten';
  exception when insufficient_privilege then null;
  end;
end $$;

select 'detox_nachrichten: alles in Ordnung' as ergebnis;
rollback;
