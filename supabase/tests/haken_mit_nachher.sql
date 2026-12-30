-- Prüft „Post erstellt heißt auch abgehakt“ (Migration 20261230010000_haken_mit_nachher, Maria Arkadieff, 2026-12-30).
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;

insert into auth.users (id, instance_id, aud, role, email) values
 ('00000000-0000-4000-e200-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ha@test.local');
update public.profiles set handle = 'Haken A', kiez = 'Leipzig' where id = '00000000-0000-4000-e200-00000000000a';
insert into public.profile_settings (user_id) values ('00000000-0000-4000-e200-00000000000a') on conflict do nothing;
insert into public.reminders (id, user_id, want, per_week) values
 ('88888888-8888-4888-a888-8888888888f1','00000000-0000-4000-e200-00000000000a','spazieren', 6),
 ('88888888-8888-4888-a888-8888888888f2','00000000-0000-4000-e200-00000000000a','lesen', 3),
 ('88888888-8888-4888-a888-8888888888f3','00000000-0000-4000-e200-00000000000a','joggen', 2);
insert into public.reminders (id, user_id, want, on_date) values
 ('88888888-8888-4888-a888-8888888888f4','00000000-0000-4000-e200-00000000000a','fenster putzen', current_date);
grant update on public.reminders to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-e200-00000000000a","role":"authenticated"}';

do $$
declare
  v_a uuid; v_b uuid; v_c uuid; v_n integer; v_label text;
begin
  -- 1. „Starten (mit Post)“, Timer, Nachher woanders gepostet (Feed, Post, Mitteilung): abgehakt mit Post und Markierung
  v_a := public.start_before_after(null, 'Spazieren', null, null);
  update public.reminders set started_challenge_id = v_a where id = '88888888-8888-4888-a888-8888888888f1';
  perform public.start_before_after_timer(v_a);
  perform public.finish_before_after(v_a);
  select count(*) into v_n from public.reminder_done where reminder_id = '88888888-8888-4888-a888-8888888888f1' and challenge_id = v_a;
  if v_n <> 1 then raise exception 'FAIL: Nachher gepostet, aber nicht abgehakt (%)', v_n; end if;
  select routine_label into v_label from public.challenges where id = v_a;
  if v_label is distinct from 'Spazieren 1/6' then raise exception 'FAIL: Markierung %', v_label; end if;
  if (select started_challenge_id from public.reminders where id = '88888888-8888-4888-a888-8888888888f1') is not null then
    raise exception 'FAIL: Erinnerung hängt noch an der fertigen Me-Challenge';
  end if;

  -- 2. „Fertig – mit Post“ hat schon abgehakt und verknüpft: kein zweiter Haken
  v_b := public.start_before_after(null, 'Lesen', null, null);
  update public.reminders set started_challenge_id = v_b where id = '88888888-8888-4888-a888-8888888888f2';
  insert into public.reminder_done (reminder_id) values ('88888888-8888-4888-a888-8888888888f2');
  perform public.link_routine_post(
    (select id from public.reminder_done where reminder_id = '88888888-8888-4888-a888-8888888888f2'), v_b, 'Lesen 1/3');
  update public.reminders set started_challenge_id = null where id = '88888888-8888-4888-a888-8888888888f2';
  perform public.finish_before_after(v_b);
  select count(*) into v_n from public.reminder_done where reminder_id = '88888888-8888-4888-a888-8888888888f2';
  if v_n <> 1 then raise exception 'FAIL: Fertig – mit Post doppelt abgehakt (%)', v_n; end if;

  -- 2b. Einmalige Aufgabe, Nachher ohne Timer: abgehakt, Markierung 1/1
  v_b := public.start_before_after(null, 'Fenster putzen', null, null);
  update public.reminders set started_challenge_id = v_b where id = '88888888-8888-4888-a888-8888888888f4';
  perform public.finish_before_after(v_b);
  if not exists (select 1 from public.reminder_done where reminder_id = '88888888-8888-4888-a888-8888888888f4' and challenge_id = v_b) then
    raise exception 'FAIL: Einmalige Aufgabe nicht abgehakt';
  end if;
  select routine_label into v_label from public.challenges where id = v_b;
  if v_label is distinct from 'Fenster putzen 1/1' then raise exception 'FAIL: Markierung einmalig %', v_label; end if;

  -- 3. Vorbereitung: Me-Challenge, die der Server nach 48 h postet
  v_c := public.start_before_after(null, 'Joggen', null, null);
  update public.reminders set started_challenge_id = v_c where id = '88888888-8888-4888-a888-8888888888f3';
  perform public.start_before_after_timer(v_c);
  perform set_config('t.c', v_c::text, true);
end $$;

-- 3. Der Server postet (ohne angemeldete Person): kein Haken, ob es erledigt ist, weiß niemand
reset role;
set local request.jwt.claims = '{}';
update public.challenges set timer_started_at = now() - interval '49 hours' where id = current_setting('t.c')::uuid;
select public.publish_due_before_after();
do $$ begin
  if exists (select 1 from public.reminder_done where reminder_id = '88888888-8888-4888-a888-8888888888f3') then
    raise exception 'FAIL: Server hat beim Posten abgehakt';
  end if;
  if (select finished_at from public.challenges where id = current_setting('t.c')::uuid) is null then
    raise exception 'FAIL: Server hat nicht gepostet';
  end if;
end $$;

select 'haken_mit_nachher: alles in Ordnung' as ergebnis;
rollback;
