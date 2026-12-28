-- Posten aus dem eigenen Schaufenster auch ohne eigenen Kiez (Maria Arkadieff, 2026-12-26): „Die Leute, die sich ohne
-- Kiez anmelden, die sollen auch posten können im öffentlichen Schaufenster.“ Anlass: Wer über kiezcoins.de/schaufenster
-- ein Schaufenster anlegt, überspringt das Onboarding; ohne `profiles.kiez` lehnte `is_active_member()` den ersten Post ab.
--
-- Neu ist `may_post_as(showcase)`: wie bisher `is_active_member()`, oder – nur für Posts eines Schaufensters, in dem
-- die Person posten darf (`may_post_showcase`) – ein Konto mit Deckname, nicht gesperrt, nicht pausiert. Für alle
-- anderen Posts bleibt der eigene Kiez Pflicht. Der Rest der Regeln bleibt Wort für Wort.
--
-- Läuft auch mehrfach ohne Fehler.

create or replace function public.may_post_as(p_showcase uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_member()
      or (p_showcase is not null
          and public.may_post_showcase(p_showcase)
          and exists (
            select 1
              from public.profiles p
              join public.profile_settings s on s.user_id = p.id
             where p.id = (select auth.uid())
               and p.handle is not null
               and p.banned_at is null
               and (s.paused_until is null or s.paused_until < now())
          ));
$$;

revoke all on function public.may_post_as(uuid) from public, anon;
grant execute on function public.may_post_as(uuid) to authenticated, service_role;

-- Policy „Challenge erstellen“: einzige Änderung is_active_member() → may_post_as(showcase_id)
drop policy if exists "Challenge erstellen" on public.challenges;
create policy "Challenge erstellen" on public.challenges for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and group_id is null
    and type = any (array['individual', 'photo'])
    and assignee_id is null
    and accepted_at is null
    and reported_at is null
    and confirmed_at is null
    and paid_marked_at is null
    and paid_at is null
    and closed_at is null
    and report_photo_path is null
    and (status = 'draft' or (status = 'open' and deadline > now()))
    and (image_path is null or image_path like ((select auth.uid())::text || '/%'))
    and (select public.may_post_as(showcase_id))
    and (bounty_amount is null
         or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.can_offer_bounties))
  );

-- publish_challenge: Entwürfe eines Schaufensters ebenso (einzige Änderung im elsif-Zweig)
create or replace function public.publish_challenge(p_challenge_id uuid, p_deadline timestamp with time zone)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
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
  elsif not public.may_post_as(v.showcase_id) then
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
$function$;

-- restore_challenge: gelöschte Schaufenster-Posts wieder veröffentlichen (einzige Änderung in der Kiez-Prüfung)
create or replace function public.restore_challenge(p_challenge_id uuid, p_deadline timestamp with time zone default null)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v public.challenges;
  v_post boolean;
begin
  select * into v from public.challenges
   where id = p_challenge_id and author_id = auth.uid() and status = 'deleted';
  if not found then perform public.challenge_not_changed('wieder veröffentlicht werden'); end if;
  v_post := v.type in ('photo', 'before_after');

  if v.group_id is null and not public.may_post_as(v.showcase_id) then
    raise exception 'Bitte leg zuerst Deinen Kiez fest.' using errcode = 'P0001', hint = 'not_active_member';
  end if;
  if not v_post and coalesce(p_deadline, v.deadline) <= now() then
    raise exception 'Die Frist muss in der Zukunft liegen.' using errcode = 'P0001', hint = 'invalid_deadline';
  end if;
  if v.bounty_amount is not null
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.can_offer_bounties) then
    raise exception 'Du kannst gerade keine Bounties anbieten.' using errcode = 'P0001', hint = 'no_bounties';
  end if;

  update public.challenges
     set status = 'open', deleted_at = null,
         deadline = case when v_post then v.deadline else coalesce(p_deadline, v.deadline) end
   where id = p_challenge_id;
end;
$function$;
