-- Prüft Migration 20261229000600_dauer_und_tageszeit (Maria Arkadieff, 2026-12-29): feste Dauer, Spanne und Tageszeit
-- lassen sich speichern, Unsinn nicht, und alte Schreibweise ohne die Spalten geht weiter. Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e600-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','dt-a@test.local');

-- Alte App: ohne die neuen Spalten
insert into public.reminders (user_id, want, per_week) values ('00000000-0000-4000-e600-00000000000a', 'Alt', 2);
-- Feste Dauer, Spanne, Tageszeiten
insert into public.reminders (user_id, want, per_week, duration_min) values ('00000000-0000-4000-e600-00000000000a', 'Fest', 2, 30);
insert into public.reminders (user_id, want, per_week, duration_min, duration_max, daytimes)
  values ('00000000-0000-4000-e600-00000000000a', 'Spanne', 6, 30, 90, '{morning,evening}');

do $$ begin
  begin
    insert into public.reminders (user_id, want, per_week, duration_max) values ('00000000-0000-4000-e600-00000000000a', 'Nur bis', 1, 60);
    raise exception 'FAIL: Ende ohne Anfang gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.reminders (user_id, want, per_week, duration_min, duration_max) values ('00000000-0000-4000-e600-00000000000a', 'Rückwärts', 1, 90, 30);
    raise exception 'FAIL: Spanne rückwärts gespeichert';
  exception when check_violation then null;
  end;
  begin
    insert into public.reminders (user_id, want, per_week, daytimes) values ('00000000-0000-4000-e600-00000000000a', 'Nachts', 1, '{night}');
    raise exception 'FAIL: unbekannte Tageszeit gespeichert';
  exception when check_violation then null;
  end;
end $$;

rollback;
