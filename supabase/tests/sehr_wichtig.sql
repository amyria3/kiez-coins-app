-- Prüft Migration 20261229000700_sehr_wichtig (Maria Arkadieff, 2026-12-29): alte Schreibweise bekommt „nicht sehr
-- wichtig“, neue speichert den Schalter. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e700-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','sw-a@test.local');

insert into public.reminders (user_id, want, on_date, until_time) values ('00000000-0000-4000-e700-00000000000a', 'Alt', current_date, '18:00');
insert into public.reminders (user_id, want, on_date, until_time, important) values ('00000000-0000-4000-e700-00000000000a', 'Steuer', current_date, '18:00', true);

do $$ begin
  if (select important from public.reminders where want = 'Alt' and user_id = '00000000-0000-4000-e700-00000000000a') then
    raise exception 'FAIL: alte Schreibweise ist sehr wichtig';
  end if;
  if not (select important from public.reminders where want = 'Steuer' and user_id = '00000000-0000-4000-e700-00000000000a') then
    raise exception 'FAIL: Schalter nicht gespeichert';
  end if;
end $$;

rollback;
