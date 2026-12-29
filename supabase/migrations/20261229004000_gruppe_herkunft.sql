-- Wo eine Gruppe gegründet wurde (Maria, 29.12.2026): Die Seitenleiste des Kalenders zeigt Gruppen aus dem Kalender
-- („Kalender teilen“) getrennt von Gruppen aus KiezCoins Network.
--
-- Bestand: Bis heute legten beide Apps Gruppen über dieselbe Funktion `create_group` an, die Herkunft steht nirgends.
-- Alle bestehenden Gruppen gelten deshalb als „network“. Gruppen, die seit „Kalender teilen“ (#1380, 29.12.2026) im
-- Kalender gegründet wurden, lassen sich nur von Hand umstellen.

alter table public.groups add column if not exists created_in text not null default 'network';
do $$ begin
  alter table public.groups add constraint groups_created_in_check check (created_in in ('network', 'calendar'));
exception when duplicate_object then null; end $$;

-- Nur ergänzend (Maria, 29.12.2026: Migrationen selbst einspielen, nur was nichts löscht oder umbaut): Die bisherige
-- `create_group(text)` bleibt unverändert und legt weiter „network“ an (Spaltenvorgabe), KiezCoins läuft wie bisher.
-- Daneben eine zweite Fassung mit Herkunft, die der Kalender mit `p_created_in` aufruft. Ohne Vorgabewert, damit ein
-- Aufruf nur mit `p_name` eindeutig die alte Fassung trifft.
create or replace function public.create_group(p_name text, p_created_in text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if nullif(btrim(p_name), '') is null or char_length(btrim(p_name)) > 40 then
    perform public.group_error('Gib der Gruppe einen Namen mit höchstens 40 Zeichen.', 'name_invalid');
  end if;
  if p_created_in not in ('network', 'calendar') then
    perform public.group_error('Unbekannte Herkunft der Gruppe.', 'origin_invalid');
  end if;
  perform public.check_group_slot();
  loop
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from public.groups g where g.invite_code = v_code);
  end loop;
  insert into public.groups (name, founder_id, invite_code, created_in)
  values (btrim(p_name), auth.uid(), v_code, p_created_in)
  returning id into v_id;
  insert into public.group_members (group_id, user_id, role) values (v_id, auth.uid(), 'founder');
  return v_id;
end;
$$;

revoke all on function public.create_group(text, text) from public, anon;
grant execute on function public.create_group(text, text) to authenticated;
