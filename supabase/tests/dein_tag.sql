-- Prüft Migration 20261229000500_dein_tag (Maria Arkadieff, 2026-12-28): Standardwerte, Reihenfolge der Uhrzeiten,
-- nur eigene Zeile lesbar und änderbar, Gäste sehen nichts. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird
-- am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e500-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','dt-a@test.local'),
 ('00000000-0000-4000-e500-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','dt-b@test.local');

-- Alte Schreibweise der Apps: ohne die neuen Spalten, beide Schalter aus
insert into public.reminders (id, user_id, want) values ('00000000-0000-4000-e500-0000000000f1', '00000000-0000-4000-e500-00000000000a', 'Yoga');
do $$ begin
  if (select fits_early or fits_late from public.reminders where id = '00000000-0000-4000-e500-0000000000f1') then
    raise exception 'FAIL: Schalter nicht aus';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-e500-00000000000a","role":"authenticated"}', true);

insert into public.routine_day default values;
do $$ begin
  if (select day_start::text || day_end::text from public.routine_day) <> '08:00:0021:00:00' then
    raise exception 'FAIL: Standardzeiten falsch';
  end if;
end $$;
update public.reminders set fits_late = true where id = '00000000-0000-4000-e500-0000000000f1';

do $$ begin
  update public.routine_day set day_start = '22:00', day_end = '07:00';
  raise exception 'FAIL: Feierabend vor Tagesbeginn gespeichert';
exception when check_violation then null;
end $$;

-- Für jemand anderen anlegen geht nicht
do $$ begin
  insert into public.routine_day (user_id) values ('00000000-0000-4000-e500-00000000000b');
  raise exception 'FAIL: Fremde Zeile angelegt';
exception when insufficient_privilege then null;
end $$;

-- B sieht A nicht
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-e500-00000000000b","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.routine_day) then raise exception 'FAIL: Fremder Tag lesbar'; end if;
end $$;

reset role;
set local role anon;
do $$ begin
  perform 1 from public.routine_day;
  raise exception 'FAIL: Gast liest routine_day';
exception when insufficient_privilege then null;
end $$;

rollback;
