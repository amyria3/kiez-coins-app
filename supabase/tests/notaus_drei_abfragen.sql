-- Prüft den Notaus für Angaben im Schaufenster und Einladungen in Gruppen (Migration 20261209000200, Daria,
-- 2026-12-09). Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion, wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-d900-00000000009a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d9a@test.local'),
 ('00000000-0000-4000-d900-00000000009b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d9b@test.local');
insert into public.groups (id, name, founder_id, invite_code) values
 ('00000000-0000-4000-d900-00000000009c', 'Auentee', '00000000-0000-4000-d900-00000000009a', 'AUENOT');
insert into public.group_members (group_id, user_id, role) values
 ('00000000-0000-4000-d900-00000000009c', '00000000-0000-4000-d900-00000000009a', 'founder') on conflict do nothing;
insert into public.showcases (id, group_id, name, slug, visibility, phone, address, card_only)
values ('00000000-0000-4000-d900-00000000009d', '00000000-0000-4000-d900-00000000009c', 'Auentee', 'auentee-notaus', 'public',
        '030 999', 'Auenstraße 9', array['phone']);
update public.notaus set abgeschaltet = true, grund = 'Wir prüfen eine Lücke.' where key = 'schaufenster_oeffentlich';

set local role authenticated;
do $$
declare v_ok boolean := false;
begin
  -- Mitglied der Gruppe: sieht trotz Häkchen alles
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-d900-00000000009a","role":"authenticated"}', true);
  if public.showcase_private('00000000-0000-4000-d900-00000000009d') ->> 'phone' is distinct from '030 999'
     or public.showcase_details('00000000-0000-4000-d900-00000000009d') is null then
    raise exception 'FAIL: Mitglied der Gruppe sieht sein Schaufenster bei Notaus nicht';
  end if;
  -- Nicht-Mitglied: dieselbe Meldung wie bei jedem Notaus
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-d900-00000000009b","role":"authenticated"}', true);
  begin
    perform public.showcase_private('00000000-0000-4000-d900-00000000009d');
  exception when sqlstate 'PT503' then
    v_ok := sqlerrm = 'Öffentliche Schaufenster ist vorübergehend abgeschaltet. Wir prüfen eine Lücke.';
  end;
  if not v_ok then raise exception 'FAIL: Nicht-Mitglied bekommt Angaben im Schaufenster trotz Notaus'; end if;
  v_ok := false;
  begin
    perform public.showcase_details('00000000-0000-4000-d900-00000000009d');
  exception when sqlstate 'PT503' then v_ok := true;
  end;
  if not v_ok then raise exception 'FAIL: showcase_details trotz Notaus'; end if;
end $$;

-- Ohne Häkchen: Nicht-Mitglied bekommt die Angaben ohne das Ausgeblendete, wie bisher
reset role;
update public.notaus set abgeschaltet = false where key = 'schaufenster_oeffentlich';
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-d900-00000000009b","role":"authenticated"}', true);
  if public.showcase_private('00000000-0000-4000-d900-00000000009d') ->> 'address' is distinct from 'Auenstraße 9'
     or public.showcase_private('00000000-0000-4000-d900-00000000009d') ->> 'phone' is not null then
    raise exception 'FAIL: Verhalten ohne Notaus hat sich geändert';
  end if;
end $$;

-- Einladungen in Gruppen: Vorschau und Beitritt hängen am neuen Häkchen
reset role;
do $$
declare v_ok boolean := false;
begin
  if not exists (select 1 from public.notaus where key = 'gruppen_einladungen'
                   and pfade @> '{/rpc/group_invite_preview,/rpc/join_group}' and not abgeschaltet) then
    raise exception 'FAIL: Zeile gruppen_einladungen fehlt oder ist aus';
  end if;
  update public.notaus set abgeschaltet = true where key = 'gruppen_einladungen';
  perform set_config('request.path', '/rpc/join_group', true);
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  begin
    perform public.notaus_pruefen();
  exception when sqlstate 'PT503' then v_ok := true;
  end;
  if not v_ok then raise exception 'FAIL: Beitritt per Code trotz Notaus'; end if;
  if has_function_privilege('authenticated', 'public.notaus_halt(text)', 'execute') then
    raise exception 'FAIL: notaus_halt von außen aufrufbar';
  end if;
  raise notice 'ok notaus_drei_abfragen';
end $$;
rollback;
