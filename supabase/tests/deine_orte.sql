-- Prüft Migration 20261230000500_deine_orte: Orte nur für die Person selbst, Unsinn wird abgewiesen, höchstens 10 Orte.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f300-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','do-a@test.local'),
 ('00000000-0000-4000-f300-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','do-b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f300-00000000000a","role":"authenticated"}', true);

insert into public.travel_places (name, latitude, longitude, weekdays, from_time, until_time)
  values ('Arbeit', 51.339, 12.342, '{1,2,3,4,5}', '09:00', '17:00');
insert into public.travel_places (name, latitude, longitude) values ('Atelier', 51.33, 12.33);
-- Nachtschicht über Mitternacht ist erlaubt
insert into public.travel_places (name, latitude, longitude, weekdays, from_time, until_time)
  values ('Nachtdienst', 51.3, 12.3, '{6}', '22:00', '06:00');

do $$ begin
  if (select count(*) from public.travel_places) <> 3 then raise exception 'FAIL: Orte nicht gespeichert'; end if;
  if (select latitude from public.travel_places where name = 'Arbeit') <> 51.339 then raise exception 'FAIL: Punkt verändert'; end if;
  begin
    insert into public.travel_places (name, latitude, longitude) values ('   ', 51.3, 12.3);
    raise exception 'FAIL: leerer Name gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_places (name, latitude, longitude, weekdays) values ('Uni', 51.3, 12.3, '{0,8}');
    raise exception 'FAIL: Wochentag außerhalb 1–7 gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_places (name, latitude, longitude, from_time) values ('Uni', 51.3, 12.3, '09:00');
    raise exception 'FAIL: von ohne bis gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.travel_places (user_id, name, latitude, longitude) values ('00000000-0000-4000-f300-00000000000b', 'Fremd', 51.3, 12.3);
    raise exception 'FAIL: Ort für jemand anderen gespeichert';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Genauer als 100 m wird gerundet gespeichert
insert into public.travel_places (name, latitude, longitude) values ('Genau', 51.33333, 12.34567);
do $$ begin
  if (select latitude::text || ' ' || longitude::text from public.travel_places where name = 'Genau') <> '51.333 12.346' then
    raise exception 'FAIL: Punkt nicht auf 100 m gerundet';
  end if;
end $$;

-- Höchstens 10 Orte
insert into public.travel_places (name, latitude, longitude) select 'Ort ' || i, 51.3, 12.3 from generate_series(1, 6) i;
do $$ begin
  begin
    insert into public.travel_places (name, latitude, longitude) values ('Elfter', 51.3, 12.3);
    raise exception 'FAIL: elfter Ort gespeichert';
  exception when check_violation then null;
  end;
end $$;

-- Die andere Person sieht und ändert nichts
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f300-00000000000b","role":"authenticated"}', true);
update public.travel_places set name = 'Weg';
delete from public.travel_places;
do $$ begin
  if exists (select 1 from public.travel_places) then raise exception 'FAIL: fremde Orte sichtbar'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-f300-00000000000a","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.travel_places where name <> 'Weg') <> 10 then raise exception 'FAIL: fremde Änderung an Orten'; end if;
end $$;

-- Gäste ohne Anmeldung sehen nichts
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.travel_places;
    raise exception 'FAIL: Gast liest Orte';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
