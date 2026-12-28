-- Blockieren im gemeinsamen Kalender (Maria Arkadieff, 28.12.2026, auf die Frage, ob Blockierte gemeinsame Einträge
-- wie „Elternabend“ weiter sehen sollen: „Nein.“). Sicherheitscheck vom selben Abend.
--
-- Regel, wie beim übrigen Blockieren in der App beidseitig (is_blocked_between): Wer blockiert und wer blockiert
-- wurde, sehen voneinander nichts mehr im Gruppenkalender, weder die Einträge der anderen Person noch ihre Antworten
-- bei „Wer ist dabei“ noch ihre Freigabe. Einträge der übrigen Mitglieder bleiben für beide sichtbar. Der Kalender der
-- Gruppe gehört allen, darum verschwindet nur, was die andere Person beiträgt.
--   - Lesen (RLS): group_entries, group_entry_people, calendar_shares; group_entry_done folgt den Einträgen.
--   - Antworten, Abhaken, Ändern und Löschen eines verborgenen Eintrags: „Diesen Eintrag gibt es nicht mehr.“
--   - „Wer ist dabei“: Blockierte kann man nicht eintragen, und wer einen Eintrag ändert, wirft sie nicht heraus
--     (die Person sieht sie dort ja nicht).
--   - Tagesplan und Erinnerungen (group_entries_open_on) lassen verborgene Einträge aus. Mitteilungen von Person zu
--     Person hält queue_push schon zurück.
-- calendar_busy blendet Blockierte seit 20261228003000 aus.

-- Sieht p_user den Eintrag? Ohne Ersteller:in (Konto gelöscht) und eigene immer. Nur für Funktionen der Datenbank:
-- Mit freier Person verriete sie, wer wen blockiert hat.
create or replace function public.group_entry_seen(e public.group_entries, p_user uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select e.created_by is null or e.created_by = p_user or not public.is_blocked_between(e.created_by, p_user);
$$;
revoke execute on function public.group_entry_seen(public.group_entries, uuid) from public, anon, authenticated;

-- Dasselbe für die angemeldete Person, für die Lese-Regeln
create or replace function public.group_entry_seen_by_me(e public.group_entries)
returns boolean language sql stable security definer set search_path to '' as $$
  select public.group_entry_seen(e, (select auth.uid()));
$$;
revoke execute on function public.group_entry_seen_by_me(public.group_entries) from public, anon;
grant execute on function public.group_entry_seen_by_me(public.group_entries) to authenticated;

drop policy if exists "Mitglieder lesen" on public.group_entries;
create policy "Mitglieder lesen" on public.group_entries for select to authenticated
  using (public.in_group_calendar(group_id) and public.group_entry_seen_by_me(group_entries));
-- Die Unterabfrage auf group_entries läuft selbst durch dessen RLS: verborgene Einträge nehmen ihre Zeilen mit
drop policy if exists "Mitglieder lesen" on public.group_entry_people;
create policy "Mitglieder lesen" on public.group_entry_people for select to authenticated
  using (public.in_group_calendar(group_id) and not coalesce(public.is_blocked_between_own(user_id, (select auth.uid())), false)
    and exists (select 1 from public.group_entries e where e.id = group_entry_people.entry_id));
drop policy if exists "Mitglieder lesen" on public.calendar_shares;
create policy "Mitglieder lesen" on public.calendar_shares for select to authenticated
  using (public.in_group_calendar(group_id) and not coalesce(public.is_blocked_between_own(user_id, (select auth.uid())), false));

create or replace function public.save_group_entry(p_id uuid, p_group uuid, p_entry jsonb, p_people uuid[] default null)
returns uuid language plpgsql security definer set search_path to '' as $$
declare
  v_id uuid := p_id;
  v_old public.group_entries;
  v_new public.group_entries;
  v_name text;
  v_added uuid[];
  u uuid;
begin
  if v_id is not null then
    select * into v_old from public.group_entries where id = v_id;
    if v_old.id is null or not public.group_entry_seen(v_old, auth.uid()) then perform public.group_error('Diesen Eintrag gibt es nicht mehr.', 'not_found'); end if;
    p_group := v_old.group_id;
  end if;
  if not public.can_edit_group_calendar(p_group) then
    perform public.group_error('Das darfst Du gerade nicht. In diesem Kalender tragen nur bestimmte Mitglieder ein.', 'not_editor');
  end if;
  if p_people is not null and exists (
    select 1 from unnest(p_people) x where not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = x)
  ) then
    perform public.group_error('Eingetragen werden können nur Mitglieder der Gruppe.', 'not_member');
  end if;

  if v_id is null then
    insert into public.group_entries (group_id, created_by, want, description, weekdays, on_date, at_time, until_time, place, phone, link, remind_before)
    values (p_group, auth.uid(), btrim(p_entry ->> 'want'), nullif(btrim(p_entry ->> 'description'), ''),
      (select array_agg(x::smallint order by x::smallint) from jsonb_array_elements_text(nullif(p_entry -> 'weekdays', 'null'::jsonb)) x),
      (p_entry ->> 'on_date')::date, (p_entry ->> 'at_time')::time, (p_entry ->> 'until_time')::time,
      nullif(btrim(p_entry ->> 'place'), ''), nullif(btrim(p_entry ->> 'phone'), ''), nullif(btrim(p_entry ->> 'link'), ''),
      (p_entry ->> 'remind_before')::smallint)
    returning * into v_new;
    v_id := v_new.id;
  else
    update public.group_entries set
      want = btrim(p_entry ->> 'want'), description = nullif(btrim(p_entry ->> 'description'), ''),
      weekdays = (select array_agg(x::smallint order by x::smallint) from jsonb_array_elements_text(nullif(p_entry -> 'weekdays', 'null'::jsonb)) x),
      on_date = (p_entry ->> 'on_date')::date, at_time = (p_entry ->> 'at_time')::time, until_time = (p_entry ->> 'until_time')::time,
      place = nullif(btrim(p_entry ->> 'place'), ''), phone = nullif(btrim(p_entry ->> 'phone'), ''), link = nullif(btrim(p_entry ->> 'link'), ''),
      remind_before = (p_entry ->> 'remind_before')::smallint, updated_at = now()
    where id = v_id returning * into v_new;
  end if;

  select p.handle into v_name from public.profiles p where p.id = auth.uid();
  if p_people is not null then
    -- Wer mit mir blockiert ist, kommt nicht dazu und fällt auch nicht heraus: Ich sehe die Person dort nicht
    select coalesce(array_agg(x), '{}') into v_added from unnest(p_people) x
     where not public.is_blocked_between(x, auth.uid()) and not exists (select 1 from public.group_entry_people e where e.entry_id = v_id and e.user_id = x);
    delete from public.group_entry_people where entry_id = v_id and not (user_id = any (p_people))
      and not public.is_blocked_between(user_id, auth.uid());
    insert into public.group_entry_people (entry_id, group_id, user_id, answer, answered_at)
    select v_id, p_group, x, case when x = auth.uid() then 'yes' else 'open' end, case when x = auth.uid() then now() end
      from unnest(v_added) x;
    -- „Tom hat Dich bei „Elternabend, Mo. 28.12. um 19:30“ eingetragen.“ queue_push lässt die eigene Person aus.
    foreach u in array v_added loop
      perform public.group_push(u, p_group, coalesce(v_name, 'Jemand') || ' hat Dich eingetragen',
        public.group_entry_title(v_new) || '. Bist Du dabei?', public.group_entry_url(v_new));
    end loop;
  end if;

  -- Tag oder Uhrzeit geändert: Wer dabei ist, erfährt es, wenn der Termin in den nächsten 7 Tagen liegt
  if v_old.id is not null and (v_old.on_date, v_old.at_time, v_old.until_time, v_old.weekdays)
       is distinct from (v_new.on_date, v_new.at_time, v_new.until_time, v_new.weekdays)
     and (v_new.on_date is null or v_new.on_date <= current_date + 7) then
    for u in select e.user_id from public.group_entry_people e where e.entry_id = v_id and e.answer <> 'no'
               and not (e.user_id = any (coalesce(v_added, '{}'))) loop
      perform public.group_push(u, p_group, public.capitalized(v_new.want) || ' ist jetzt '
        || coalesce(nullif(public.group_entry_when(v_new.on_date, v_new.weekdays, v_new.at_time, v_new.until_time), ''), 'ohne Tag'),
        'Geändert von ' || coalesce(v_name, 'einem Mitglied') || '.', public.group_entry_url(v_new));
    end loop;
  end if;
  return v_id;
end;
$$;

create or replace function public.delete_group_entry(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v public.group_entries;
  v_name text;
  u uuid;
begin
  select * into v from public.group_entries where id = p_id;
  if v.id is null or not public.group_entry_seen(v, auth.uid()) then return; end if;
  if not public.can_edit_group_calendar(v.group_id) then
    perform public.group_error('Das darfst Du gerade nicht. In diesem Kalender tragen nur bestimmte Mitglieder ein.', 'not_editor');
  end if;
  select p.handle into v_name from public.profiles p where p.id = auth.uid();
  if v.on_date is null or v.on_date between current_date and current_date + 7 then
    for u in select e.user_id from public.group_entry_people e where e.entry_id = p_id and e.answer <> 'no' loop
      perform public.group_push(u, v.group_id, public.group_entry_title(v) || ' fällt aus',
        coalesce(v_name, 'Ein Mitglied') || ' hat den Eintrag gelöscht.', '/routine');
    end loop;
  end if;
  delete from public.group_entries where id = p_id;
end;
$$;

create or replace function public.answer_group_entry(p_id uuid, p_answer text)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v public.group_entries;
  v_name text;
begin
  if p_answer not in ('yes', 'no') then perform public.group_error('Antwort fehlt.', 'bad_answer'); end if;
  select * into v from public.group_entries where id = p_id;
  if v.id is null or not public.in_group_calendar(v.group_id) or not public.group_entry_seen(v, auth.uid()) then
    perform public.group_error('Diesen Eintrag gibt es nicht mehr.', 'not_found');
  end if;
  insert into public.group_entry_people (entry_id, group_id, user_id, answer, answered_at)
  values (p_id, v.group_id, auth.uid(), p_answer, now())
  on conflict (entry_id, user_id) do update set answer = excluded.answer, answered_at = now();
  if p_answer = 'no' and v.created_by is not null then
    select p.handle into v_name from public.profiles p where p.id = auth.uid();
    perform public.group_push(v.created_by, v.group_id, coalesce(v_name, 'Jemand') || ' kann nicht',
      public.group_entry_title(v) || '.', public.group_entry_url(v));
  end if;
end;
$$;

create or replace function public.set_group_entry_done(p_id uuid, p_day date, p_done boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v public.group_entries;
  v_group uuid;
begin
  select * into v from public.group_entries e where e.id = p_id;
  v_group := v.group_id;
  if v_group is null or not public.in_group_calendar(v_group) or not public.group_entry_seen(v, auth.uid()) then
    perform public.group_error('Diesen Eintrag gibt es nicht mehr.', 'not_found');
  end if;
  if p_done then
    insert into public.group_entry_done (entry_id, day, user_id) values (p_id, p_day, auth.uid())
    on conflict (entry_id, day) do nothing;
  else
    delete from public.group_entry_done where entry_id = p_id and day = p_day;
  end if;
end;
$$;

create or replace function public.group_entries_open_on(p_user uuid, p_tz text, p_day date)
returns setof public.group_entries language sql stable security definer set search_path to '' as $$
  select e.* from public.group_entries e
  join public.groups g on g.id = e.group_id and g.calendar_on
  join public.group_members m on m.group_id = e.group_id and m.user_id = p_user
  where (e.on_date = p_day or (e.on_date is null and e.weekdays @> array[extract(isodow from p_day)::smallint]))
    and coalesce((select pr.notify from public.group_calendar_prefs pr where pr.group_id = e.group_id and pr.user_id = p_user), true)
    and coalesce((select pr.shown from public.group_calendar_prefs pr where pr.group_id = e.group_id and pr.user_id = p_user), true)
    and case when exists (select 1 from public.group_entry_people x where x.entry_id = e.id)
      then exists (select 1 from public.group_entry_people x where x.entry_id = e.id and x.user_id = p_user and x.answer <> 'no')
      else true end
    and not exists (select 1 from public.group_entry_done d where d.entry_id = e.id and d.day = p_day)
    and public.group_entry_seen(e, p_user);
$$;

revoke execute on function public.group_entries_open_on(uuid, text, date) from public, anon, authenticated;
revoke execute on function public.save_group_entry(uuid, uuid, jsonb, uuid[]) from public, anon;
revoke execute on function public.delete_group_entry(uuid) from public, anon;
revoke execute on function public.answer_group_entry(uuid, text) from public, anon;
revoke execute on function public.set_group_entry_done(uuid, date, boolean) from public, anon;
grant execute on function public.save_group_entry(uuid, uuid, jsonb, uuid[]), public.delete_group_entry(uuid),
  public.answer_group_entry(uuid, text), public.set_group_entry_done(uuid, date, boolean) to authenticated;
