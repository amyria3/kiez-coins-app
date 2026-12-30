-- Prüft Migration 20261230002000_orte_zweite_woche: jede zweite Woche nur mit Montag als Startwoche, bisherige Orte
-- gelten jede Woche. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f400-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','zw-a@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f400-00000000000a","role":"authenticated"}', true);

insert into public.travel_places (name, latitude, longitude, weekdays) values ('Arbeit', 51.3, 12.3, '{1,2,3,4,5}');
insert into public.travel_places (name, latitude, longitude, weekdays, week_rhythm, week_from)
  values ('Atelier', 51.3, 12.3, '{3}', 2, '2026-12-28');

do $$ begin
  if (select week_rhythm from public.travel_places where name = 'Arbeit') <> 1 then raise exception 'FAIL: Standard ist nicht jede Woche'; end if;
  begin
    insert into public.travel_places (name, latitude, longitude, weekdays, week_rhythm) values ('Ohne Start', 51.3, 12.3, '{1}', 2);
    raise exception 'FAIL: jede zweite Woche ohne Startwoche gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_places (name, latitude, longitude, weekdays, week_rhythm, week_from) values ('Dienstag', 51.3, 12.3, '{1}', 2, '2026-12-29');
    raise exception 'FAIL: Startwoche ohne Montag gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_places (name, latitude, longitude, weekdays, week_rhythm, week_from) values ('Drei', 51.3, 12.3, '{1}', 3, '2026-12-28');
    raise exception 'FAIL: jede dritte Woche gespeichert';
  exception when check_violation then null;
  end;
end $$;

rollback;
