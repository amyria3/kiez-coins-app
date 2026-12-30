-- Prüft Migration 20261230011000_abo_gemeinsame_eintraege: Ins Abo kommen gemeinsame Einträge nur für Mitglieder, an
-- sie gerichtet oder an niemanden, und nicht bei ausgeschaltetem „anzeigen“. Konten dürfen die Funktion nicht rufen.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-f600-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ag-a@test.local'),
 ('00000000-0000-4000-f600-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ag-b@test.local'),
 ('00000000-0000-4000-f600-00000000000c','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ag-c@test.local');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-f600-0000000000f1', 'Familie', '00000000-0000-4000-f600-00000000000a', 'AGFAMZ');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-f600-0000000000f1', '00000000-0000-4000-f600-00000000000a', 'founder'),
 ('00000000-0000-4000-f600-0000000000f1', '00000000-0000-4000-f600-00000000000b', 'member')
on conflict (group_id, user_id) do nothing;
update public.groups set calendar_on = true where id = '00000000-0000-4000-f600-0000000000f1';
-- Für alle: Müll rausbringen jeden Montag; nur für B: Jonas abholen morgen 15:00
insert into public.group_entries (id, group_id, created_by, want, weekdays, on_date, at_time) values
 ('00000000-0000-4000-f600-0000000000e1', '00000000-0000-4000-f600-0000000000f1', '00000000-0000-4000-f600-00000000000a', 'Müll rausbringen', '{1}', null, null),
 ('00000000-0000-4000-f600-0000000000e2', '00000000-0000-4000-f600-0000000000f1', '00000000-0000-4000-f600-00000000000a', 'Jonas abholen', null, current_date + 1, '15:00');
insert into public.group_entry_people (entry_id, group_id, user_id) values
 ('00000000-0000-4000-f600-0000000000e2', '00000000-0000-4000-f600-0000000000f1', '00000000-0000-4000-f600-00000000000b');

do $$
declare
  a constant uuid := '00000000-0000-4000-f600-00000000000a';
  b constant uuid := '00000000-0000-4000-f600-00000000000b';
  c constant uuid := '00000000-0000-4000-f600-00000000000c';
begin
  if (select array_agg(want order by want) from public.routine_feed_group_entries(a)) is distinct from array['Müll rausbringen'] then
    raise exception 'FAIL: A sieht nicht genau „Müll rausbringen“';
  end if;
  if (select count(*) from public.routine_feed_group_entries(b)) <> 2 then
    raise exception 'FAIL: B sieht nicht beide Einträge';
  end if;
  if exists (select 1 from public.routine_feed_group_entries(c)) then
    raise exception 'FAIL: Nicht-Mitglied sieht Einträge';
  end if;
  -- B lehnt ab und schaltet die Gruppe danach aus
  update public.group_entry_people set answer = 'no' where entry_id = '00000000-0000-4000-f600-0000000000e2' and user_id = b;
  if (select count(*) from public.routine_feed_group_entries(b)) <> 1 then
    raise exception 'FAIL: abgelehnter Eintrag steht im Abo';
  end if;
  insert into public.group_calendar_prefs (group_id, user_id, shown) values ('00000000-0000-4000-f600-0000000000f1', b, false);
  if exists (select 1 from public.routine_feed_group_entries(b)) then
    raise exception 'FAIL: ausgeschaltete Gruppe steht im Abo';
  end if;
  if has_function_privilege('authenticated', 'public.routine_feed_group_entries(uuid)', 'execute')
     or has_function_privilege('anon', 'public.routine_feed_group_entries(uuid)', 'execute') then
    raise exception 'FAIL: Konten dürfen die Funktion rufen';
  end if;
end;
$$;

rollback;
