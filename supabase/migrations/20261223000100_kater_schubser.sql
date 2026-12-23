-- Der Kater schubst (Maria Arkadieff, 22.12.2026, Thread „Fehlende Benachrichtigungen nachrüsten“: Erinnerungen wie
-- bei Duolingo, mit dem Kater als Figur, „ein bisschen sachlicher, manchmal auch ein bisschen aggressiver oder
-- spielerisch, aber eben nicht so überdreht emotional“; Häufigkeit „gut durchdenken“). Konzept mit Bildern:
-- /mnt/project-files/kater-erinnerungen/2026-12-23_konzept.md. Am 23.12.2026 von Maria bestätigt: nach dem zweiten
-- Schubser schweigt der Kater zu diesem Ding bis zur nächsten Woche. Die Mitteilung behält das App-Symbol.
--
-- * Wochenziel („x-mal pro Woche“) hinkt hinterher → höchstens ein Schubser am Tag, zu der Uhrzeit, zu der die Person
--   das Ding sonst abhakt (Mittel der letzten 4 Wochen, sonst 18:00). Erster in der Woche sachlich, zweiter frecher,
--   danach Ruhe bis Montag. Hinterher heißt: Es bleibt mehr zu tun, als die restlichen Tage im Schnitt hergeben, oder
--   heute ist der Lieblingstag und es ist noch nicht erledigt.
-- * Abendrückblick: einmal am Tag, wenn heute noch etwas offen ist (feste Tage, einmalige von heute, überfällige
--   einmalige). Eine halbe Stunde vor der Zeit, zu der die Person abends meist abhakt, zwischen 18:00 und 21:30, sonst 21:00.
-- * Niemand wird zurückgelockt: Wer die App drei Tage nicht geöffnet hat (keine Sitzung erneuert), hört nichts vom
--   Kater. Termine und Fristen laufen weiter, die hat die Person selbst bestellt.
-- * Ruhe zwischen 22:00 und 8:00. Lob kommt nicht als Mitteilung, nur in der App.
-- * Schalter „Der Kater schubst“ (`push_kater`), ab Werk an; er erscheint nur, wenn Erinnerungen an sind.
-- * Texte in `kater_schubser_texte`, je Lage und Ton mehrere; Maria kann sie im Tabellen-Editor ändern.
--
-- Weg: derselbe wie Erinnerungen (queue_push 'reminders' → push_outbox → Edge Function `push`), also mit Miauen und,
-- ab dem nächsten Store-Build, mit den Knöpfen „Erledigt“ und „In einer Stunde“ beim Wochenziel.
-- Voraussetzung: 20261221000100_push_erinnerungen. Läuft auch mehrfach ohne Fehler.

-- 1. Schalter
alter table public.profile_settings add column if not exists push_kater boolean not null default true;

-- 2. Texte. Platzhalter: {ding} (z. B. „Spazieren gehen“), {stand} („1 von 3“), {liste} (offene Dinge, mit Komma)
create table if not exists public.kater_schubser_texte (
  id bigint generated always as identity primary key,
  lage text not null check (lage in ('woche', 'abend')),
  ton text not null check (ton in ('sachlich', 'frech')),
  text text not null check (char_length(text) between 1 and 300),
  unique (lage, ton, text)
);
alter table public.kater_schubser_texte enable row level security;
revoke all on public.kater_schubser_texte from anon, authenticated;

insert into public.kater_schubser_texte (lage, ton, text) values
  ('woche', 'sachlich', '{ding}: {stand} diese Woche. Heute wäre gut.'),
  ('woche', 'sachlich', '{ding}: {stand} diese Woche. Heute passt es noch rein.'),
  ('woche', 'sachlich', 'Kurzer Stand: {ding}, {stand} diese Woche.'),
  ('woche', 'sachlich', '{ding}, {stand}. Ich behalte es im Auge.'),
  ('woche', 'frech', '{ding}, immer noch {stand}. Ich sag nichts. Ich schau nur.'),
  ('woche', 'frech', '{ding}: {stand}. Die Woche wird nicht länger, ich hab nachgezählt.'),
  ('woche', 'frech', '{ding}, {stand}. Ich hab schon drei Nickerchen gemacht. Du bist dran.'),
  ('woche', 'frech', '{ding}, {stand}. Ich erzähl es nicht weiter. Noch nicht.'),
  ('abend', 'sachlich', 'Noch offen: {liste}. Abhaken oder auf morgen?'),
  ('abend', 'sachlich', 'Heute noch offen: {liste}.'),
  ('abend', 'sachlich', 'Kurz vor Feierabend: {liste}. Was davon ist schon erledigt?')
on conflict do nothing;

-- 3. Was der Kater schon geschickt hat: je Person, Ding (Wochenziel) bzw. Abend und Tag
create table if not exists public.kater_schubser (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lage text not null check (lage in ('woche', 'abend')),
  -- Wochenziel: die Erinnerung; Abend: die Person selbst
  item_id uuid not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, lage, item_id, day)
);
alter table public.kater_schubser enable row level security;
revoke all on public.kater_schubser from anon, authenticated;

-- 4. Zuletzt in der App: Supabase erneuert die Sitzung, solange die App läuft (etwa stündlich)
create or replace function public.kater_recently_active(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
     where s.user_id = p_user
       and greatest(coalesce(s.refreshed_at, s.created_at), s.updated_at, s.created_at) > now() - interval '3 days'
  );
$$;
revoke execute on function public.kater_recently_active(uuid) from public, anon, authenticated;

-- Übliche Uhrzeit des Abhakens (Mittel der letzten 4 Wochen), wahlweise nur für ein Ding und nur abends ab 17:00
create or replace function public.kater_usual_time(p_user uuid, p_tz text, p_reminder uuid, p_evening boolean)
returns time
language sql
stable
security definer
set search_path = ''
as $$
  select (percentile_cont(0.5) within group (order by extract(epoch from (x.done_at at time zone p_tz)::time))
          * interval '1 second')::time
    from public.reminder_done x
    join public.reminders r on r.id = x.reminder_id
   where r.user_id = p_user
     and (p_reminder is null or x.reminder_id = p_reminder)
     and x.done_at > now() - interval '28 days'
     and (not p_evening or (x.done_at at time zone p_tz)::time >= time '17:00')
  having count(*) >= 3;
$$;
revoke execute on function public.kater_usual_time(uuid, text, uuid, boolean) from public, anon, authenticated;

-- Ein Text zur Lage und zum Ton, Platzhalter gefüllt
create or replace function public.kater_text(p_lage text, p_ton text, p_ding text, p_stand text, p_liste text)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  select replace(replace(replace(t.text, '{ding}', coalesce(p_ding, '')), '{stand}', coalesce(p_stand, '')),
                 '{liste}', coalesce(p_liste, ''))
    from public.kater_schubser_texte t
   where t.lage = p_lage and t.ton = p_ton
   order by random()
   limit 1;
$$;
revoke execute on function public.kater_text(text, text, text, text, text) from public, anon, authenticated;

-- 5. Wochenziele, die heute hinterherhinken, mit Stand und üblicher Uhrzeit; das am weitesten zurückliegende zuerst
create or replace function public.kater_week_behind(p_user uuid, p_tz text, p_day date)
returns table (reminder_id uuid, want text, done_ integer, per_week integer, usual time, gap numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with w as (select date_trunc('week', p_day)::date as monday, extract(isodow from p_day)::int as dow),
  q as (
    select r.id, r.want, r.per_week::int as per_week, r.preferred_day, w.dow,
      (select count(*) from public.reminder_done x where x.reminder_id = r.id
         and (x.done_at at time zone p_tz)::date between w.monday and p_day)::int as done_,
      (select count(*) from public.reminder_skipped k where k.reminder_id = r.id
         and k.day between w.monday and p_day)::int as skipped_,
      exists (select 1 from public.reminder_done x where x.reminder_id = r.id and (x.done_at at time zone p_tz)::date = p_day)
        or exists (select 1 from public.reminder_skipped k where k.reminder_id = r.id and k.day = p_day) as today_settled
    from public.reminders r, w
    where r.user_id = p_user and r.archived_at is null and r.ended_as is null
      and r.per_week is not null and r.on_date is null and r.weekdays is null
  )
  select q.id, q.want, q.done_, q.per_week,
    coalesce(public.kater_usual_time(p_user, p_tz, q.id, false), time '18:00'),
    -- Was bleibt, minus was die restlichen Tage (heute eingeschlossen) im Schnitt hergeben
    (q.per_week - q.done_ - q.skipped_) - q.per_week * (8 - q.dow) / 7.0
  from q
  where not q.today_settled and q.per_week - q.done_ - q.skipped_ > 0
    and ((q.per_week - q.done_ - q.skipped_) > q.per_week * (8 - q.dow) / 7.0 or q.preferred_day = q.dow)
  order by 6 desc, q.want;
$$;
revoke execute on function public.kater_week_behind(uuid, text, date) from public, anon, authenticated;

-- 6. Was heute abend noch offen ist: feste Tage und einmalige von heute, überfällige einmalige
create or replace function public.kater_evening_open(p_user uuid, p_tz text, p_day date)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select string_agg(public.capitalized(o.want), ', ' order by o.sort, o.want)
    from (
      -- Gleich lautende nur einmal
      select distinct on (lower(a.want)) a.want, a.sort from (
      select r.want, 0 as sort from public.reminders_open_on(p_user, p_tz, p_day) r
      union all
      select r.want, 1 from public.reminders r
       where r.user_id = p_user and r.archived_at is null and r.ended_as is null
         and r.on_date < p_day and r.on_date >= p_day - 14
         and not exists (select 1 from public.reminder_done x where x.reminder_id = r.id)
         and not exists (select 1 from public.reminder_skipped k where k.reminder_id = r.id and k.day = r.on_date)
      ) a
      order by lower(a.want), a.sort
    ) o;
$$;
revoke execute on function public.kater_evening_open(uuid, text, date) from public, anon, authenticated;

-- 7. Alle 5 Minuten (mit den Erinnerungen): Schubser und Abendrückblick einreihen
create or replace function public.queue_kater_nudges(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  u record;
  b record;
  v_local timestamp;
  v_day date;
  v_monday date;
  v_sent integer;
  v_at time;
  v_list text;
  v_count integer := 0;
begin
  for u in
    select p.user_id, p.tz from public.reminder_push_people() p
      join public.profile_settings s on s.user_id = p.user_id
     where s.push_kater and public.kater_recently_active(p.user_id)
  loop
    v_local := p_now at time zone u.tz;
    v_day := v_local::date;
    v_monday := date_trunc('week', v_day)::date;
    -- Ruhe zwischen 22:00 und 8:00
    continue when v_local::time < time '08:00' or v_local::time >= time '22:00';

    -- Wochenziel: höchstens ein Schubser am Tag
    if not exists (select 1 from public.kater_schubser k where k.user_id = u.user_id and k.lage = 'woche' and k.day = v_day) then
      for b in select * from public.kater_week_behind(u.user_id, u.tz, v_day) loop
        select count(*) into v_sent from public.kater_schubser k
         where k.user_id = u.user_id and k.lage = 'woche' and k.item_id = b.reminder_id and k.day >= v_monday;
        -- Nach dem zweiten Schubser schweigt der Kater zu diesem Ding bis Montag (Maria, 23.12.2026)
        continue when v_sent >= 2;
        -- Erst zur üblichen Uhrzeit, und nur bis 21:00, damit der Abendrückblick nicht gleich hinterherkommt
        exit when v_local::time < b.usual or v_local::time >= time '21:00';
        insert into public.kater_schubser (user_id, lage, item_id, day) values (u.user_id, 'woche', b.reminder_id, v_day)
        on conflict do nothing;
        if found then
          perform public.queue_push(u.user_id, 'reminders', 'Cat The Cäptn',
            public.kater_text('woche', case when v_sent = 0 then 'sachlich' else 'frech' end,
              public.capitalized(b.want), b.done_ || ' von ' || b.per_week, null),
            '/routine/' || b.reminder_id);
          v_count := v_count + 1;
        end if;
        exit;
      end loop;
    end if;

    -- Abendrückblick: einmal am Tag
    v_at := least(greatest(coalesce(public.kater_usual_time(u.user_id, u.tz, null, true), time '21:30') - interval '30 minutes',
                           time '18:00'), time '21:30');
    if v_local::time >= v_at
       and not exists (select 1 from public.kater_schubser k where k.user_id = u.user_id and k.lage = 'abend' and k.day = v_day) then
      v_list := public.kater_evening_open(u.user_id, u.tz, v_day);
      if v_list is not null then
        insert into public.kater_schubser (user_id, lage, item_id, day) values (u.user_id, 'abend', u.user_id, v_day)
        on conflict do nothing;
        if found then
          perform public.queue_push(u.user_id, 'reminders', 'Cat The Cäptn',
            public.kater_text('abend', 'sachlich', null, null, left(v_list, 200)), '/routine');
          v_count := v_count + 1;
        end if;
      end if;
    end if;
  end loop;
  delete from public.kater_schubser where created_at < now() - interval '30 days';
  return v_count;
end;
$$;
revoke execute on function public.queue_kater_nudges(timestamptz) from public, anon, authenticated;

select cron.schedule('kater-schubser', '*/5 * * * *', 'select public.queue_kater_nudges()');
