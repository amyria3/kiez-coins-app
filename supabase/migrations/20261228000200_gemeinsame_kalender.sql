-- Gemeinsame Kalender (Maria Arkadieff, 2026-12-28: „Bauen wir das fertig“; Plan „Kalender gemeinsam nutzen“,
-- https://claude.ai/artifact/6SJuG74HGVAuqZa58oj4rb, Mockup /mnt/project-files/kalender-teilen/2026-12-28_E-gemeinsam-nutzen.png).
--
-- Ein gemeinsamer Kalender ist eine Gruppe mit eingeschaltetem Kalender (Entscheidung 1). Drei Formen:
-- Jede Gruppe hat ihn von Anfang an (AGENTS.md: neue Funktionen starten eingeschaltet); die Gründer:in kann ihn ausschalten.
-- 1. Gemeinsam bearbeiten: Einträge gehören der Gruppe (`group_entries`). Wer bearbeiten darf, regelt
--    `groups.calendar_editors` wie `showcases.posters` beim Schaufenster (Entscheidung 3, Standard alle).
-- 2. Mittragen: „Wer ist dabei“ (`group_entry_people`) mit „Bin dabei“ / „Kann nicht“.
-- 3. Nur ansehen: Jede Person gibt der Gruppe ihren eigenen Kalender frei: nichts, „Nur, wann Du Zeit hast“ (busy) oder
--    „Alle Termine mit Titel“ (titles), Tabelle `calendar_shares`. Gelesen wird das nur über `calendar_busy`, die bei
--    busy nie einen Titel herausgibt.
--
-- Pflichtregeln aus dem Fahrplan: nur erweitern. `reminders` und seine Zugriffsregel bleiben unberührt, denn App und
-- KI-Schnittstelle lesen `reminders` ohne Filter auf die Person (src/data/reminders.ts, supabase/functions/ki).
-- Austritt aus der Gruppe löscht Zuordnung, Freigabe und Schalter der Person sofort (Fremdschlüssel auf group_members).
--
-- Mitteilungen laufen ganz in der Datenbank (`queue_due_reminders`, `queue_push`), die Edge Function `push` bleibt,
-- wie sie ist. Kategorie `reminders`, also derselbe Schalter wie für eigene Erinnerungen.

-- ---------- Gruppe: Kalender an, wer darf bearbeiten ----------

alter table public.groups add column if not exists calendar_on boolean not null default true;
alter table public.groups add column if not exists calendar_editors text not null default 'group';
do $$ begin
  alter table public.groups add constraint groups_calendar_editors_check check (calendar_editors in ('founder', 'team', 'group'));
exception when duplicate_object then null; end $$;
alter table public.group_members add column if not exists can_edit_calendar boolean not null default false;

-- ---------- Einträge ----------

create table if not exists public.group_entries (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  -- Wer ihn eingetragen hat; nach Austritt oder gelöschtem Konto bleibt der Eintrag („früheres Mitglied“)
  created_by uuid references public.profiles(id) on delete set null,
  want text not null check (char_length(btrim(want)) between 1 and 60),
  description text check (description is null or char_length(description) <= 500),
  weekdays smallint[] check (weekdays is null or weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  on_date date,
  at_time time,
  until_time time,
  place text check (place is null or char_length(place) <= 200),
  phone text check (phone is null or char_length(phone) <= 40),
  link text check (link is null or char_length(link) <= 500),
  remind_before smallint check (remind_before is null or remind_before between 0 and 1440),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Einmalig an einem Tag oder an festen Wochentagen, nicht beides (wie reminders_art); ohne Tag keine Uhrzeit
  constraint group_entries_art check (num_nonnulls(nullif(coalesce(cardinality(weekdays), 0), 0), on_date) <= 1),
  constraint group_entries_ohne_datum_ohne_zeit check (
    num_nonnulls(nullif(coalesce(cardinality(weekdays), 0), 0), on_date) = 1 or (at_time is null and until_time is null))
);
create index if not exists group_entries_group_idx on public.group_entries (group_id, on_date);

-- Wer ist dabei: Antwort offen, ja (Bin dabei) oder nein (Kann nicht)
create table if not exists public.group_entry_people (
  entry_id uuid not null references public.group_entries(id) on delete cascade,
  group_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  answer text not null default 'open' check (answer in ('open', 'yes', 'no')),
  answered_at timestamptz,
  primary key (entry_id, user_id),
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);
create index if not exists group_entry_people_user_idx on public.group_entry_people (user_id);

-- Erledigt: je Eintrag und Tag einmal für alle („Müll rausgebracht“), mit der Person, die es war
create table if not exists public.group_entry_done (
  entry_id uuid not null references public.group_entries(id) on delete cascade,
  day date not null,
  user_id uuid references public.profiles(id) on delete set null,
  done_at timestamptz not null default now(),
  primary key (entry_id, day)
);

-- Nur ansehen: was die Gruppe von meinem eigenen Kalender sieht. Keine Zeile = nichts.
create table if not exists public.calendar_shares (
  group_id uuid not null,
  user_id uuid not null,
  level text not null check (level in ('busy', 'titles')),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id),
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);

-- Je Person: gemeinsamen Kalender anzeigen, Mitteilungen dazu (Muster routine_calendars.shown / notify)
create table if not exists public.group_calendar_prefs (
  group_id uuid not null,
  user_id uuid not null default auth.uid(),
  shown boolean not null default true,
  notify boolean not null default true,
  primary key (group_id, user_id),
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);

-- Jede Person bekommt ihre eigene Erinnerung an denselben Eintrag
alter table public.reminder_pushes drop constraint if exists reminder_pushes_pkey;
alter table public.reminder_pushes add constraint reminder_pushes_pkey primary key (item_id, fire_at, user_id);

-- ---------- Rechte ----------

-- Mitglied einer Gruppe mit eingeschaltetem Kalender
create or replace function public.in_group_calendar(p_group uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.groups g join public.group_members m on m.group_id = g.id
     where g.id = p_group and g.calendar_on and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.can_edit_group_calendar(p_group uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.groups g join public.group_members m on m.group_id = g.id
     where g.id = p_group and g.calendar_on and m.user_id = (select auth.uid())
       and (m.role = 'founder' or g.calendar_editors = 'group' or (g.calendar_editors = 'team' and m.can_edit_calendar))
  );
$$;

alter table public.group_entries enable row level security;
alter table public.group_entry_people enable row level security;
alter table public.group_entry_done enable row level security;
alter table public.calendar_shares enable row level security;
alter table public.group_calendar_prefs enable row level security;

-- Lesen dürfen Mitglieder, Schreiben geht nur über die Funktionen unten (eine Stelle für beide Apps und die KI)
drop policy if exists "Mitglieder lesen" on public.group_entries;
create policy "Mitglieder lesen" on public.group_entries for select to authenticated using (public.in_group_calendar(group_id));
drop policy if exists "Mitglieder lesen" on public.group_entry_people;
create policy "Mitglieder lesen" on public.group_entry_people for select to authenticated using (public.in_group_calendar(group_id));
drop policy if exists "Mitglieder lesen" on public.group_entry_done;
create policy "Mitglieder lesen" on public.group_entry_done for select to authenticated
  using (exists (select 1 from public.group_entries e where e.id = entry_id and public.in_group_calendar(e.group_id)));
-- Die Stufe der anderen sehen Mitglieder („Tom zeigt, wann Zeit ist“), die Termine dahinter nur über calendar_busy
drop policy if exists "Mitglieder lesen" on public.calendar_shares;
create policy "Mitglieder lesen" on public.calendar_shares for select to authenticated using (public.in_group_calendar(group_id));
drop policy if exists "Eigene" on public.group_calendar_prefs;
create policy "Eigene" on public.group_calendar_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.is_group_member(group_id));

revoke all on public.group_entries, public.group_entry_people, public.group_entry_done, public.calendar_shares from anon;
revoke insert, update, delete on public.group_entries, public.group_entry_people, public.group_entry_done, public.calendar_shares from authenticated;
revoke all on public.group_calendar_prefs from anon;

-- ---------- Texte für Mitteilungen ----------

-- „Mo. 28.12. um 19:30“, „montags um 19:30“, „Mo. 28.12.“
create or replace function public.group_entry_when(p_on date, p_weekdays smallint[], p_at time, p_until time)
returns text language sql immutable set search_path to '' as $$
  select btrim(
    case
      when p_on is not null then (array['Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.', 'So.'])[extract(isodow from p_on)::int]
        || ' ' || to_char(p_on, 'DD.MM.')
      when cardinality(p_weekdays) = 1 then (array['montags', 'dienstags', 'mittwochs', 'donnerstags', 'freitags', 'samstags', 'sonntags'])[p_weekdays[1]]
      else ''
    end
    || case
      when p_at is not null then ' um ' || to_char(p_at, 'FMHH24:MI')
      when p_until is not null and p_until <> time '23:59' then ' bis ' || to_char(p_until, 'FMHH24:MI')
      else ''
    end);
$$;

create or replace function public.group_entry_title(e public.group_entries)
returns text language sql stable set search_path to '' as $$
  select '„' || public.capitalized(e.want) || coalesce(', ' || nullif(public.group_entry_when(e.on_date, e.weekdays, e.at_time, e.until_time), ''), '') || '“';
$$;

create or replace function public.group_entry_url(e public.group_entries)
returns text language sql stable set search_path to '' as $$
  select '/routine?' || coalesce('tag=' || to_char(e.on_date, 'YYYY-MM-DD') || '&', '') || 'karte=' || public.url_encoded('g:' || e.id);
$$;

-- Mitteilung zu einem gemeinsamen Eintrag: nur, wenn die Person für diesen Kalender „Mitteilungen“ anhat und ihn zeigt
create or replace function public.group_push(p_user uuid, p_group uuid, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if coalesce((select pr.notify and pr.shown from public.group_calendar_prefs pr where pr.group_id = p_group and pr.user_id = p_user), true) then
    perform public.queue_push(p_user, 'reminders', p_title, p_body, p_url);
  end if;
end;
$$;

-- ---------- Schreiben ----------

-- Kalender der Gruppe an- und ausschalten, „Wer darf bearbeiten“: nur die Gründer:in
create or replace function public.set_group_calendar(p_group uuid, p_on boolean, p_editors text default null)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid() and m.role = 'founder') then
    perform public.group_error('Das darf nur die Gründer:in der Gruppe.', 'not_founder');
  end if;
  update public.groups set calendar_on = p_on, calendar_editors = coalesce(p_editors, calendar_editors) where id = p_group;
end;
$$;

create or replace function public.set_calendar_editor(p_group uuid, p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = auth.uid() and m.role = 'founder') then
    perform public.group_error('Das darf nur die Gründer:in der Gruppe.', 'not_founder');
  end if;
  update public.group_members set can_edit_calendar = p_on where group_id = p_group and user_id = p_user;
end;
$$;

-- Freigabe des eigenen Kalenders für eine Gruppe: null = nichts, 'busy', 'titles'
create or replace function public.share_my_calendar(p_group uuid, p_level text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.is_group_member(p_group) then
    perform public.group_error('Du bist nicht in dieser Gruppe.', 'not_member');
  end if;
  if p_level is null then
    delete from public.calendar_shares where group_id = p_group and user_id = auth.uid();
  else
    insert into public.calendar_shares (group_id, user_id, level) values (p_group, auth.uid(), p_level)
    on conflict (group_id, user_id) do update set level = excluded.level, updated_at = now();
  end if;
end;
$$;

-- Anlegen (p_id null) oder ändern. p_entry: want, description, weekdays, on_date, at_time, until_time, place, phone,
-- link, remind_before (fehlende Schlüssel = leer). p_people: wer dabei ist, nur Mitglieder; null lässt sie, wie sie sind.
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
    if v_old.id is null then perform public.group_error('Diesen Eintrag gibt es nicht mehr.', 'not_found'); end if;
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
    select coalesce(array_agg(x), '{}') into v_added from unnest(p_people) x
     where not exists (select 1 from public.group_entry_people e where e.entry_id = v_id and e.user_id = x);
    delete from public.group_entry_people where entry_id = v_id and not (user_id = any (p_people));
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
  if v.id is null then return; end if;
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

-- „Bin dabei“ (yes) / „Kann nicht“ (no). Wer noch nicht dabei war, kommt dazu. Bei „Kann nicht“ erfährt es,
-- wer den Eintrag angelegt hat.
create or replace function public.answer_group_entry(p_id uuid, p_answer text)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v public.group_entries;
  v_name text;
begin
  if p_answer not in ('yes', 'no') then perform public.group_error('Antwort fehlt.', 'bad_answer'); end if;
  select * into v from public.group_entries where id = p_id;
  if v.id is null or not public.in_group_calendar(v.group_id) then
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

-- Erledigt für einen Tag (einmalige: ihr Tag). p_done false nimmt den Haken zurück.
create or replace function public.set_group_entry_done(p_id uuid, p_day date, p_done boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_group uuid;
begin
  select e.group_id into v_group from public.group_entries e where e.id = p_id;
  if v_group is null or not public.in_group_calendar(v_group) then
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

-- ---------- Lesen: Kalender anderer ----------

-- Termine mit Uhrzeit aus den eigenen Kalendern der Mitglieder, die meinen Gruppen ihren Kalender freigeben.
-- Stufe busy: nur Anfang und Ende, title bleibt leer. Ohne „bis“ zählt eine Stunde. Eigene Einträge nie.
create or replace function public.calendar_busy(p_from date, p_to date)
returns table (group_id uuid, user_id uuid, name text, day date, starts time, ends time, title text)
language sql stable security definer set search_path to '' as $$
  with shares as (
    select distinct on (s.user_id) s.group_id, s.user_id, s.level
      from public.calendar_shares s
      join public.groups g on g.id = s.group_id and g.calendar_on
      join public.group_members me on me.group_id = s.group_id and me.user_id = (select auth.uid())
     where s.user_id <> (select auth.uid()) and (p_to - p_from) between 0 and 62
     -- Wer mehreren gemeinsamen Gruppen freigibt, erscheint einmal, mit der offeneren Stufe
     order by s.user_id, (s.level = 'titles') desc
  ),
  days as (select d::date as d from generate_series(p_from, p_to, interval '1 day') d)
  select s.group_id, s.user_id, p.handle, d.d, r.at_time,
    coalesce(r.until_time, least(r.at_time + interval '1 hour', time '23:59')),
    case when s.level = 'titles' then public.capitalized(r.want) end
  from shares s
  join public.profiles p on p.id = s.user_id
  join public.reminders r on r.user_id = s.user_id and r.archived_at is null and r.ended_as is null and r.at_time is not null
  join days d on r.on_date = d.d or (r.on_date is null and r.weekdays @> array[extract(isodow from d.d)::smallint])
  order by d.d, r.at_time;
$$;

-- ---------- Mitteilungen ----------

-- Gemeinsame Einträge, die eine Person an einem Tag betreffen: ihre Gruppen mit Kalender an und Mitteilungen an.
-- Mit „Wer ist dabei“: nur die, die nicht abgesagt haben. Ohne: alle Mitglieder (Entscheidung 4).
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
    and not exists (select 1 from public.group_entry_done d where d.entry_id = e.id and d.day = p_day);
$$;

create or replace function public.group_entry_pushes_due(p_user uuid, p_tz text, p_now timestamptz default now())
returns table (item_id uuid, fire_at timestamptz, title text, body text, url text)
language sql stable security definer set search_path to '' as $$
  with days as (select ((p_now at time zone p_tz)::date + n) as d from generate_series(0, 1) n),
  timed as (
    select e.id, e.want, e.place, e.created_at, e.at_time, e.until_time, d.d, g.name as gname,
      case when e.at_time is not null then 'start' else 'deadline' end as kind,
      coalesce(e.remind_before, case when e.at_time is not null then 60 else 180 end) as lead,
      (d.d + coalesce(e.at_time, e.until_time)) at time zone p_tz
        - make_interval(mins => coalesce(e.remind_before, case when e.at_time is not null then 60 else 180 end)) as fire
    from days d
    cross join lateral public.group_entries_open_on(p_user, p_tz, d.d) e
    join public.groups g on g.id = e.group_id
    where (e.at_time is not null or (e.until_time is not null and e.until_time <> time '23:59'))
      and e.remind_before is distinct from 0
  )
  select t.id, t.fire,
    public.capitalized(case when t.d > (p_now at time zone p_tz)::date then 'Morgen ' else '' end
      || case t.kind when 'start' then 'um ' || to_char(t.at_time, 'FMHH24:MI') else 'bis ' || to_char(t.until_time, 'FMHH24:MI') end
      || ': ') || public.capitalized(t.want),
    t.gname || ', ' || case
      when t.kind = 'start' then case t.lead when 15 then 'in 15 Minuten.' when 60 then 'in einer Stunde.'
        when 180 then 'in drei Stunden.' when 1440 then 'morgen ist es so weit.' else 'in ' || t.lead || ' Minuten.' end
      else case t.lead when 15 then 'noch 15 Minuten Zeit.' when 60 then 'noch eine Stunde Zeit.'
        when 180 then 'noch drei Stunden Zeit.' when 1440 then 'noch einen Tag Zeit.' else 'noch ' || t.lead || ' Minuten Zeit.' end
    end || coalesce(' Ort: ' || nullif(btrim(t.place), '') || '.', ''),
    '/routine?tag=' || to_char(t.d, 'YYYY-MM-DD') || '&karte=' || public.url_encoded('g:' || t.id)
      || coalesce('&ort=' || public.url_encoded(nullif(btrim(t.place), '')), '')
  from timed t
  where t.fire <= p_now and t.fire > p_now - interval '15 minutes' and t.created_at < t.fire;
$$;

-- Tagesplan um 8:00 zählt gemeinsame Einträge mit („Elternabend um 19:30 (Familie)“)
CREATE OR REPLACE FUNCTION public.reminder_day_plan(p_user uuid, p_tz text, p_day date)
 RETURNS TABLE(items integer, body text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with week as (select date_trunc('week', p_day)::date as monday, extract(isodow from p_day)::int as dow),
  entries as (
    -- Feste Tage und einmalige von heute
    select coalesce(r.at_time, nullif(r.until_time, time '23:59')) as t,
      public.capitalized(r.want) || case
        when r.at_time is not null then ' um ' || to_char(r.at_time, 'FMHH24:MI')
        when r.until_time is not null and r.until_time <> time '23:59' then ' bis ' || to_char(r.until_time, 'FMHH24:MI')
        else ''
      end as label
    from public.reminders_open_on(p_user, p_tz, p_day) r
    union all
    -- x-mal pro Woche, wenn es knapp wird oder heute der Lieblingstag ist
    select null, public.capitalized(q.want) || ' (noch ' || q.left_ || '× diese Woche)'
    from (
      select r.want, r.preferred_day,
        greatest(0, r.per_week
          - (select count(*) from public.reminder_skipped k where k.reminder_id = r.id and k.day between w.monday and p_day)
          - (select count(*) from public.reminder_done x where x.reminder_id = r.id
               and (x.done_at at time zone p_tz)::date between w.monday and p_day))::int as left_,
        w.dow,
        exists (select 1 from public.reminder_done x where x.reminder_id = r.id and (x.done_at at time zone p_tz)::date = p_day)
          or exists (select 1 from public.reminder_skipped k where k.reminder_id = r.id and k.day = p_day) as today_settled
      from public.reminders r, week w
      where r.user_id = p_user and r.archived_at is null and r.ended_as is null
        and r.per_week is not null and r.on_date is null and r.weekdays is null
    ) q
    where q.left_ > 0 and not q.today_settled
      and ((q.preferred_day is not null and q.dow >= q.preferred_day) or 8 - q.dow - q.left_ < 2)
    union all
    -- Gemerkte Schaufenster-Termine
    select (e.starts_at at time zone p_tz)::time, e.title || ' um ' || to_char(e.starts_at at time zone p_tz, 'FMHH24:MI')
    from public.event_saves es join public.showcase_events e on e.id = es.event_id
    where es.user_id = p_user and e.cancelled_at is null and (e.starts_at at time zone p_tz)::date = p_day
    union all
    -- Eingebundene Kalender mit Schalter an
    select (ce.starts_at at time zone p_tz)::time,
      ce.title || coalesce(' um ' || to_char(ce.starts_at at time zone p_tz, 'FMHH24:MI'), '')
    from public.routine_calendar_events ce join public.routine_calendars c on c.id = ce.calendar_id
    where ce.user_id = p_user and c.shown and c.notify
      and coalesce((ce.starts_at at time zone p_tz)::date, ce.day) = p_day
    union all
    -- Gemeinsame Kalender (Migration 20261228000200)
    select coalesce(ge.at_time, nullif(ge.until_time, time '23:59')),
      public.capitalized(ge.want) || case
        when ge.at_time is not null then ' um ' || to_char(ge.at_time, 'FMHH24:MI')
        when ge.until_time is not null and ge.until_time <> time '23:59' then ' bis ' || to_char(ge.until_time, 'FMHH24:MI')
        else ''
      end || ' (' || g.name || ')'
    from public.group_entries_open_on(p_user, p_tz, p_day) ge join public.groups g on g.id = ge.group_id
  )
  select count(*)::int, string_agg(label, ', ' order by t nulls last, label)
  from entries
  having count(*) > 0;
$function$;

CREATE OR REPLACE FUNCTION public.queue_due_reminders(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u record;
  it record;
  v_local timestamp;
  v_plan_at timestamptz;
  v_plan record;
  v_count integer := 0;
begin
  for u in select * from public.reminder_push_people() loop
    -- Eigene Erinnerungen und gemeinsame Kalender; der Schlüssel enthält die Person, damit jede ihre bekommt
    for it in select * from public.reminder_pushes_due(u.user_id, u.tz, p_now)
              union all select * from public.group_entry_pushes_due(u.user_id, u.tz, p_now) loop
      insert into public.reminder_pushes (item_id, fire_at, user_id) values (it.item_id, it.fire_at, u.user_id)
      on conflict do nothing;
      if found then
        perform public.queue_push(u.user_id, 'reminders', it.title, it.body, it.url);
        v_count := v_count + 1;
      end if;
    end loop;
    v_local := p_now at time zone u.tz;
    v_plan_at := (v_local::date + time '08:00') at time zone u.tz;
    if p_now >= v_plan_at and p_now < v_plan_at + interval '15 minutes' then
      select * into v_plan from public.reminder_day_plan(u.user_id, u.tz, v_local::date);
      if v_plan.items is not null then
        -- Kennung des Tagesplans: die Person selbst, je Tag ein Zeitpunkt
        insert into public.reminder_pushes (item_id, fire_at, user_id) values (u.user_id, v_plan_at, u.user_id)
        on conflict do nothing;
        if found then
          perform public.queue_push(u.user_id, 'reminders', 'Heute in Deiner Routine', v_plan.body, '/routine');
          v_count := v_count + 1;
        end if;
      end if;
    end if;
  end loop;
  delete from public.reminder_pushes where created_at < now() - interval '30 days';
  return v_count;
end;
$function$;

-- Nur der Server ruft die Mitteilungs-Funktionen auf
revoke execute on function public.group_entries_open_on(uuid, text, date) from public, anon, authenticated;
revoke execute on function public.group_entry_pushes_due(uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.group_entry_title(public.group_entries) from public, anon, authenticated;
revoke execute on function public.group_entry_url(public.group_entries) from public, anon, authenticated;
revoke execute on function public.group_push(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.set_group_calendar(uuid, boolean, text) from public, anon;
revoke execute on function public.set_calendar_editor(uuid, uuid, boolean) from public, anon;
revoke execute on function public.share_my_calendar(uuid, text) from public, anon;
revoke execute on function public.save_group_entry(uuid, uuid, jsonb, uuid[]) from public, anon;
revoke execute on function public.delete_group_entry(uuid) from public, anon;
revoke execute on function public.answer_group_entry(uuid, text) from public, anon;
revoke execute on function public.set_group_entry_done(uuid, date, boolean) from public, anon;
revoke execute on function public.calendar_busy(date, date) from public, anon;
grant execute on function public.set_group_calendar(uuid, boolean, text), public.set_calendar_editor(uuid, uuid, boolean),
  public.share_my_calendar(uuid, text), public.save_group_entry(uuid, uuid, jsonb, uuid[]), public.delete_group_entry(uuid),
  public.answer_group_entry(uuid, text), public.set_group_entry_done(uuid, date, boolean), public.calendar_busy(date, date)
  to authenticated;
