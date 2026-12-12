-- Rätsel gestalten (Maria Arkadieff, 12.12.2026): „Sowohl den Rätselpost als auch den Belohnungspost gestalten können
-- selbst und unter anderem auch mit den Aufklebern.“
--
-- Zwei Ebenen, zwei Orte:
--   - Das Rätselblatt (Frage) ist öffentlich: Schrift in `challenges.riddle_question_font` (Format wie `sheet_font`),
--     Sticker in `challenges.riddle_question_stickers` (Format wie `stickers`, dieselbe Prüfung). Statt des Blatts
--     kann die Frage ein Bild haben (Maria Arkadieff, 12.12.2026, Karte „Ja, Bild an der Frage“):
--     `challenges.riddle_question_image_path`, im privaten Speicher wie alles am Rätsel; lesen darf es, wer den Post
--     sehen darf (`can_read_private_photo`). Die Sticker der Frage kleben dann auf dem Bild.
--   - Die Belohnung (Blatt oder Foto) ist privat. Ihre Sticker stehen im Entwurf wie bei jedem Post in
--     `challenges.stickers` und ziehen beim Veröffentlichen mit dem übrigen Inhalt nach `riddles.stickers` um. Danach
--     lesen sie nur Autor:in und Lösende (Regel auf `riddles`), und nur sie bekommen die Sticker-Dateien.
--
-- Voraussetzung: 20261210000100 (Rätsel), 20261210000200 (Sticker). Läuft auch zweimal ohne Fehler.

-- 1. Spalten
alter table public.challenges add column if not exists riddle_question_font text;
alter table public.challenges add column if not exists riddle_question_stickers jsonb;
alter table public.challenges add column if not exists riddle_question_image_path text;
alter table public.riddles add column if not exists stickers jsonb;

alter table public.challenges drop constraint if exists challenges_riddle_question_font_check;
alter table public.challenges add constraint challenges_riddle_question_font_check check (
  riddle_question_font is null
  or (
    riddle_question_font ~ '^[a-z]+(\|[01]\.[0-9]{2}\|(left|center))?$'
    and split_part(riddle_question_font, '|', 1) in ('inter', 'redaction', 'rubik', 'barriecito', 'nothing', 'playwrite', 'patrick', 'mono')
    and (split_part(riddle_question_font, '|', 2) = '' or split_part(riddle_question_font, '|', 2)::numeric between 0.9 and 1.3)
  )
);
alter table public.challenges drop constraint if exists challenges_riddle_question_stickers_check;
alter table public.challenges add constraint challenges_riddle_question_stickers_check check (
  riddle_question_stickers is null
  or (jsonb_typeof(riddle_question_stickers) = 'array' and jsonb_array_length(riddle_question_stickers) <= 12
      and octet_length(riddle_question_stickers::text) <= 4000)
);
create index if not exists challenges_riddle_question_stickers_idx on public.challenges
  using gin (riddle_question_stickers jsonb_path_ops) where riddle_question_stickers is not null;
create index if not exists riddles_stickers_idx on public.riddles using gin (stickers jsonb_path_ops)
  where stickers is not null;

grant update (riddle_question_font, riddle_question_stickers, riddle_question_image_path) on public.challenges to authenticated;

-- 2. Schon veröffentlichte Rätsel: Sticker der Belohnung umziehen, bevor die Bedingung sie verbietet
-- Veröffentlichte Rätsel haben ihre Zeile in `riddles` schon (publish_challenge); nur die Sticker fehlen dort noch.
update public.riddles r
   set stickers = c.stickers
  from public.challenges c
 where c.id = r.challenge_id and c.riddle_question is not null and c.status <> 'draft' and c.stickers is not null;
update public.challenges
   set stickers = null
 where riddle_question is not null and status <> 'draft' and stickers is not null;

alter table public.challenges drop constraint if exists challenges_riddle_check;
alter table public.challenges add constraint challenges_riddle_check check (
  (riddle_question is null and riddle_answers is null and riddle_question_font is null and riddle_question_stickers is null
   and riddle_question_image_path is null)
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
        and stickers is null
      )
    )
  )
);

-- 3. Prüfung der Sticker (Stand 20261210000200) auch für das Rätselblatt
create or replace function public.challenge_stickers_pruefen()
returns trigger language plpgsql set search_path = '' as $$
declare
  s jsonb;
  list jsonb;
begin
  foreach list in array array[
    case when new.stickers is distinct from (case when tg_op = 'UPDATE' then old.stickers end) then new.stickers end,
    case when new.riddle_question_stickers is distinct from (case when tg_op = 'UPDATE' then old.riddle_question_stickers end)
         then new.riddle_question_stickers end
  ] loop
    if list is null then continue; end if;
    for s in select * from jsonb_array_elements(list) loop
      if jsonb_typeof(s) <> 'object'
         or split_part(coalesce(s ->> 'path', ''), '/', 1) <> new.author_id::text
         or coalesce((s ->> 'x')::real, -1) not between 0 and 1
         or coalesce((s ->> 'y')::real, -1) not between 0 and 1
         or coalesce((s ->> 's')::real, -1) not between 0.05 and 1
         or coalesce((s ->> 'r')::real, 999) not between -180 and 180 then
        raise exception 'Sticker ungültig' using errcode = '22023';
      end if;
    end loop;
  end loop;
  return new;
end;
$$;
drop trigger if exists challenges_stickers_pruefen on public.challenges;
create trigger challenges_stickers_pruefen before insert or update of stickers, riddle_question_stickers on public.challenges
  for each row execute function public.challenge_stickers_pruefen();

-- 4. Sticker-Dateien lesen (Stand 20261210000200): auch auf dem Rätselblatt und in der Belohnung. Die Regeln auf
-- `challenges` und `riddles` gelten mit (security invoker): Die Belohnung zählt nur für Autor:in und Lösende.
create or replace function public.can_read_sticker(p_name text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.challenges c
    where c.stickers @> jsonb_build_array(jsonb_build_object('path', p_name))
       or c.riddle_question_stickers @> jsonb_build_array(jsonb_build_object('path', p_name))
  ) or exists (
    select 1 from public.riddles r
    where r.stickers @> jsonb_build_array(jsonb_build_object('path', p_name))
  );
$$;
revoke all on function public.can_read_sticker(text) from public, anon;
grant execute on function public.can_read_sticker(text) to authenticated;

-- 4b. Private Fotos lesen (Stand 20261210000100): auch das Bild an der Frage. Security invoker wie bisher: Die Regel
-- „Challenges lesen“ gilt mit, das Bild sieht nur, wer den Post sieht.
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
      or exists (select 1 from public.challenges c where c.riddle_question_image_path = p_name)
      or exists (select 1 from public.comments k where k.image_path = p_name)
      or exists (select 1 from public.showcases s
                  where p_name in (s.logo_path, s.cover_path) and public.can_see_showcase(s.id))
      or exists (select 1 from public.showcase_events e
                  where e.image_path = p_name and public.can_see_showcase(e.showcase_id))
      or exists (select 1 from public.riddles r where r.image_path = p_name or p_name = any (r.extra_image_paths));
$function$;
revoke all on function public.can_read_private_photo(text) from public, anon;
grant execute on function public.can_read_private_photo(text) to authenticated;

-- 5. Veröffentlichen (Stand 20261210000100), dazu der Umzug der Belohnungs-Sticker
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

  -- Rätsel: Inhalt, Sticker und Lösungen aus der Zeile in `riddles`, bevor der Post erscheint
  if v.riddle_question is not null then
    select coalesce(array_agg(distinct n), '{}') into v_answers
      from unnest(coalesce(v.riddle_answers, '{}')) a, lateral (select public.riddle_normalize(a) n) x
     where n <> '' and char_length(a) <= 200;
    if cardinality(v_answers) = 0 then
      raise exception 'Bitte gib die Lösung ein.' using errcode = 'P0001', hint = 'riddle_answer_required';
    end if;
    insert into public.riddles (challenge_id, author_id, answers, body, image_path, extra_image_paths, photo_text,
                                photo_text_x, photo_text_y, pages, sheet_font, stickers)
    values (v.id, v.author_id, v_answers, v.body, v.image_path, v.extra_image_paths, v.photo_text,
            v.photo_text_x, v.photo_text_y, v.pages, v.sheet_font, v.stickers)
    on conflict (challenge_id) do update
      set answers = excluded.answers, body = excluded.body, image_path = excluded.image_path,
          extra_image_paths = excluded.extra_image_paths, photo_text = excluded.photo_text,
          photo_text_x = excluded.photo_text_x, photo_text_y = excluded.photo_text_y,
          pages = excluded.pages, sheet_font = excluded.sheet_font, stickers = excluded.stickers;
    update public.challenges
       set image_path = null, extra_image_paths = '{}', photo_text = null, photo_text_x = null, photo_text_y = null,
           pages = null, sheet_font = null, body = '', riddle_answers = null, stickers = null
     where id = p_challenge_id;
  end if;

  update public.challenges
     set status = 'open', deadline = p_deadline, created_at = now()
   where id = p_challenge_id;
end;
$$;
revoke execute on function public.publish_challenge(uuid, timestamptz) from public, anon;
grant execute on function public.publish_challenge(uuid, timestamptz) to authenticated;
