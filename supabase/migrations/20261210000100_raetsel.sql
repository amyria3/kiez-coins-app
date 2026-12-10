-- Rätsel (Daria, 10.12.2026): „Man bekommt ein Foto oder einen Textpost, wenn man ein Wort oder einen kurzen Satz
-- eingibt. Die Person, die das erstellt, sollte Varianten optional hinzufügen können, damit Schreibweisen oder
-- Satzstellung eventuell aufgefangen werden.“
--
-- Ein Rätsel ist ein Post (type = 'photo', mit Foto oder Blättern) mit einer Frage. Sichtbar für alle, die den Post
-- sehen dürfen, ist nur die Frage. Foto, weitere Fotos, Text auf dem Foto, Blätter und Text liegen nach dem
-- Veröffentlichen nicht mehr in `challenges`, sondern in `riddles`. Die RLS gibt sie nur der Person, die das Rätsel
-- gestellt hat, und denen, die es gelöst haben und den Post sehen dürfen. Eine Abfrage von `challenges` kann den Inhalt
-- also nicht liefern, auch nicht mit einer selbst gebauten Abfrage an der App vorbei.
--
-- 1. Spalten `riddle_question` und `riddle_answers` in `challenges`. Im Entwurf stehen Frage und Lösungen dort, damit
--    „Als Entwurf speichern“ wie bei jedem Post geht (nur die Autor:in sieht Entwürfe). Außerhalb des Entwurfs prüft
--    eine Bedingung, dass weder Inhalt noch Lösungen in der Zeile stehen.
-- 2. Tabelle `riddles`: Lösungen (normalisiert) und Inhalt. Tabelle `riddle_guesses`: Versuche und gelöst je Person.
-- 3. riddle_normalize: Groß und klein, Umlaute (ä = ae), Akzente, Satzzeichen und Leerzeichen zählen nicht.
--    Die App rechnet dasselbe in src/data/riddle.ts (nur für Hinweise beim Erstellen, entschieden wird hier).
--    Die Varianten der Autor:in sind ein Zusatz für andere Schreibweisen oder Satzstellungen, kein Ersatz dafür.
-- 4. publish_challenge: Stand 20261107000100. Bei einem Rätsel zieht es Inhalt und Lösungen in `riddles` um, bevor der
--    Post erscheint, in derselben Transaktion. Die Erwähnungen (Trigger challenges_mentions) sehen den Text deshalb nie.
-- 5. solve_riddle: Vergleich auf dem Server. Wer den Post sehen darf, kann raten; 30 Versuche je Stunde und Rätsel
--    reichen für Menschen, die knobeln, und bremsen Skripte, die durchprobieren.
-- 6. can_read_private_photo: Fotos eines Rätsels (immer im privaten Speicher) nur für Autor:in und Lösende.
--
-- Läuft auch mehrfach ohne Fehler.

-- 1.
alter table public.challenges add column if not exists riddle_question text;
alter table public.challenges add column if not exists riddle_answers text[];

alter table public.challenges drop constraint if exists challenges_riddle_check;
alter table public.challenges add constraint challenges_riddle_check check (
  (riddle_question is null and riddle_answers is null)
  or (
    type = 'photo'
    and char_length(btrim(coalesce(riddle_question, ''))) between 1 and 300
    and (riddle_answers is null or cardinality(riddle_answers) <= 20)
    and (
      status = 'draft'
      or (
        image_path is null
        and cardinality(extra_image_paths) = 0
        and photo_text is null
        and pages is null
        and body = ''
        and riddle_answers is null
      )
    )
  )
);

grant update (riddle_question, riddle_answers) on public.challenges to authenticated;

-- 2.
create table if not exists public.riddles (
  challenge_id uuid primary key references public.challenges (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  answers text[] not null check (cardinality(answers) between 1 and 20),
  body text not null default '',
  image_path text,
  extra_image_paths text[] not null default '{}',
  photo_text text,
  photo_text_x real,
  photo_text_y real,
  pages text[],
  sheet_font text,
  created_at timestamptz not null default now(),
  check (image_path is not null or pages is not null)
);
alter table public.riddles enable row level security;
create index if not exists riddles_image_path_idx on public.riddles (image_path) where image_path is not null;

create table if not exists public.riddle_guesses (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  solved_at timestamptz,
  primary key (challenge_id, user_id)
);
alter table public.riddle_guesses enable row level security;
create index if not exists riddle_guesses_user_idx on public.riddle_guesses (user_id);

-- Gelöst und darf den Post (noch) sehen. Läuft mit den Rechten der Besitzer:in, damit die Policy can_read_challenge
-- nutzen kann; sie sagt nur etwas über die fragende Person.
create or replace function public.riddle_solved_by_me(p_challenge uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.riddle_guesses g
     where g.challenge_id = p_challenge and g.user_id = (select auth.uid()) and g.solved_at is not null
  ) and public.can_read_challenge(p_challenge);
$$;
revoke all on function public.riddle_solved_by_me(uuid) from public, anon;
grant execute on function public.riddle_solved_by_me(uuid) to authenticated;

drop policy if exists "Rätsel: Autor:in und Lösende lesen" on public.riddles;
create policy "Rätsel: Autor:in und Lösende lesen" on public.riddles
  for select to authenticated
  using (author_id = (select auth.uid()) or public.riddle_solved_by_me(challenge_id));

drop policy if exists "Rätsel: eigene Versuche lesen" on public.riddle_guesses;
create policy "Rätsel: eigene Versuche lesen" on public.riddle_guesses
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.riddles from anon, authenticated;
revoke all on public.riddle_guesses from anon, authenticated;
grant select on public.riddles to authenticated;
grant select on public.riddle_guesses to authenticated;

-- 3.
create or replace function public.riddle_normalize(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
    translate(
      replace(replace(replace(replace(lower(normalize(coalesce(p, ''), NFC)), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
      'àáâãåāăąçćčďđèéêëēėęěğìíîïīįıłñńňòóôõøōőœřśšşťùúûůūűųýÿźżž',
      'aaaaaaaacccddeeeeeeeegiiiiiiilnnnoooooooorssstuuuuuuuyyzzz'
    ),
    '[^[:alnum:]]+', ' ', 'g'
  ));
$$;
grant execute on function public.riddle_normalize(text) to authenticated;

-- 4. Stand 20261107000100, dazu der Umzug des Rätsels
create or replace function public.publish_challenge(p_challenge_id uuid, p_deadline timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.challenges;
  v_answers text[];
begin
  select * into v from public.challenges
   where id = p_challenge_id and author_id = auth.uid() and status = 'draft';
  if not found then perform public.challenge_not_changed('veröffentlicht werden'); end if;

  if v.group_id is not null then
    if not public.is_group_member(v.group_id) then
      raise exception 'Du bist nicht mehr in dieser Gruppe.' using errcode = 'P0001', hint = 'not_group_member';
    end if;
  elsif not public.is_active_member() then
    raise exception 'Bitte leg zuerst Deinen Kiez fest.' using errcode = 'P0001', hint = 'not_active_member';
  end if;
  if v.type <> 'photo' and char_length(btrim(v.title)) = 0 then
    raise exception 'Bitte gib einen Titel ein.' using errcode = 'P0001', hint = 'title_required';
  end if;
  if v.group_id is null and v.visibility = 'public' and char_length(btrim(v.location)) = 0 then
    raise exception 'Bitte gib einen Ort ein.' using errcode = 'P0001', hint = 'location_required';
  end if;
  if v.pages is not null and char_length(btrim(array_to_string(v.pages, ''))) = 0 then
    raise exception 'Bitte schreib etwas auf das Blatt.' using errcode = 'P0001', hint = 'text_required';
  end if;
  if v.image_path is null and v.pages is null and not (v.group_id is not null and v.type = 'individual') then
    raise exception 'Bitte füge ein Foto hinzu.' using errcode = 'P0001', hint = 'photo_required';
  end if;
  if p_deadline is null or p_deadline <= now() then
    raise exception 'Die Frist muss in der Zukunft liegen.' using errcode = 'P0001', hint = 'invalid_deadline';
  end if;
  if v.bounty_amount is not null
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.can_offer_bounties) then
    raise exception 'Du kannst gerade keine Bounties anbieten.' using errcode = 'P0001', hint = 'no_bounties';
  end if;

  -- Rätsel: Inhalt und Lösungen aus der Zeile in `riddles`, bevor der Post erscheint
  if v.riddle_question is not null then
    select coalesce(array_agg(distinct n), '{}') into v_answers
      from unnest(coalesce(v.riddle_answers, '{}')) a, lateral (select public.riddle_normalize(a) n) x
     where n <> '' and char_length(a) <= 200;
    if cardinality(v_answers) = 0 then
      raise exception 'Bitte gib die Lösung ein.' using errcode = 'P0001', hint = 'riddle_answer_required';
    end if;
    insert into public.riddles (challenge_id, author_id, answers, body, image_path, extra_image_paths, photo_text,
                                photo_text_x, photo_text_y, pages, sheet_font)
    values (v.id, v.author_id, v_answers, v.body, v.image_path, v.extra_image_paths, v.photo_text,
            v.photo_text_x, v.photo_text_y, v.pages, v.sheet_font)
    on conflict (challenge_id) do update
      set answers = excluded.answers, body = excluded.body, image_path = excluded.image_path,
          extra_image_paths = excluded.extra_image_paths, photo_text = excluded.photo_text,
          photo_text_x = excluded.photo_text_x, photo_text_y = excluded.photo_text_y,
          pages = excluded.pages, sheet_font = excluded.sheet_font;
    update public.challenges
       set image_path = null, extra_image_paths = '{}', photo_text = null, photo_text_x = null, photo_text_y = null,
           pages = null, sheet_font = null, body = '', riddle_answers = null
     where id = p_challenge_id;
  end if;

  update public.challenges
     set status = 'open', deadline = p_deadline, created_at = now()
   where id = p_challenge_id;
end;
$$;
revoke execute on function public.publish_challenge(uuid, timestamptz) from public, anon;
grant execute on function public.publish_challenge(uuid, timestamptz) to authenticated;

-- 5.
create or replace function public.solve_riddle(p_challenge_id uuid, p_guess text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_answers text[];
  v_guess text := public.riddle_normalize(left(coalesce(p_guess, ''), 200));
  g public.riddle_guesses;
begin
  if v_me is null or not public.can_read_challenge(p_challenge_id) then
    raise exception 'Dieses Rätsel gibt es nicht mehr.' using errcode = 'P0001', hint = 'riddle_not_found';
  end if;
  select r.answers into v_answers
    from public.riddles r join public.challenges c on c.id = r.challenge_id
   where r.challenge_id = p_challenge_id and c.status not in ('draft', 'deleted');
  if not found then
    raise exception 'Dieses Rätsel gibt es nicht mehr.' using errcode = 'P0001', hint = 'riddle_not_found';
  end if;

  insert into public.riddle_guesses (challenge_id, user_id) values (p_challenge_id, v_me)
  on conflict (challenge_id, user_id) do nothing;
  select * into g from public.riddle_guesses where challenge_id = p_challenge_id and user_id = v_me for update;
  if g.solved_at is not null then return jsonb_build_object('solved', true); end if;

  if g.window_started_at < now() - interval '1 hour' then
    g.attempts := 0;
    g.window_started_at := now();
  end if;
  if g.attempts >= 30 then
    return jsonb_build_object('solved', false, 'retry_at', g.window_started_at + interval '1 hour');
  end if;

  update public.riddle_guesses
     set attempts = g.attempts + 1,
         window_started_at = g.window_started_at,
         solved_at = case when v_guess <> '' and v_guess = any (v_answers) then now() end
   where challenge_id = p_challenge_id and user_id = v_me;
  return jsonb_build_object('solved', v_guess <> '' and v_guess = any (v_answers));
end;
$$;
revoke all on function public.solve_riddle(uuid, text) from public, anon;
grant execute on function public.solve_riddle(uuid, text) to authenticated;

-- 6. Stand 20261209000400, dazu die Fotos der Rätsel (RLS von riddles entscheidet)
create or replace function public.can_read_private_photo(p_name text)
returns boolean
language sql
stable
set search_path to ''
as $function$
  select exists (select 1 from public.challenges c where c.image_path = p_name)
      or exists (select 1 from public.challenges c where c.image_after_path = p_name)
      or exists (select 1 from public.challenges c where c.image_before_path = p_name)
      or exists (select 1 from public.challenges c where c.report_photo_path = p_name)
      or exists (select 1 from public.challenges c where p_name = any (c.extra_image_paths))
      or exists (select 1 from public.comments k where k.image_path = p_name)
      or exists (select 1 from public.showcases s
                  where p_name in (s.logo_path, s.cover_path) and public.can_see_showcase(s.id))
      or exists (select 1 from public.showcase_events e
                  where e.image_path = p_name and public.can_see_showcase(e.showcase_id))
      or exists (select 1 from public.riddles r where r.image_path = p_name or p_name = any (r.extra_image_paths));
$function$;

revoke all on function public.can_read_private_photo(text) from public, anon;
grant execute on function public.can_read_private_photo(text) to authenticated;

-- 7. Funktion „Rätsel“ in der Freischaltung, für alle an (Daria, 10.12.2026: neue Funktionen starten an)
insert into public.features (key, name, description, default_on, note) values
  ('raetsel', 'Rätsel', 'Ein Foto oder Text erst nach der richtigen Lösung zeigen', true, 'Für alle (Daria, 2026-12-10)')
on conflict (key) do nothing;
