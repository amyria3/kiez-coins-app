-- Post erstellt heißt auch abgehakt (Maria Arkadieff, 2026-12-30: „Das Abhaken mit Vorher-Nachher hat nicht abgehakt
-- quasi und nur den Post erstellt“). „Starten (mit Post)“ merkt sich die Me-Challenge an der Erinnerung
-- (`started_challenge_id`, 20261116000600). Abgehakt wurde bisher nur über „Fertig – mit Post“ auf der Seite Erledigt.
-- Wer das Nachher woanders postet (Timer im Feed, der Post selbst, Mitteilung), bekam den Post ohne Haken.
--
-- Jetzt hakt das Posten selbst ab, in derselben Transaktion: Wird `finished_at` gesetzt und hat die Person selbst
-- gepostet, bekommt jede Erinnerung, die sich diese Me-Challenge gemerkt hat, eine Erledigung mit dem Post daran, und
-- der Post die Markierung („Spazieren 2/6“). Klappt das nicht, schlägt auch das Posten fehl, und die App meldet es.
-- Gilt für jede App, die über `finish_before_after` postet (KiezCoins und KiezCoins Calendar lesen dieselbe Tabelle).
--
-- Nicht abgehakt wird, wenn der Server postet (48 h nach dem Timerstart oder zur Frist): Ob es erledigt ist, weiß
-- dann niemand. Hat „Fertig – mit Post“ schon abgehakt (Erledigung mit diesem Post), entsteht kein zweiter Haken.
create or replace function public.check_started_reminders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_week timestamptz := date_trunc('week', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin';
  v_done integer;
  v_goal integer;
  v_label text;
begin
  if new.type <> 'before_after' or new.finished_at is null or old.finished_at is not null then
    return new;
  end if;
  if auth.uid() is null or auth.uid() <> new.author_id then
    return new;
  end if;
  if not exists (select 1 from public.reminder_done d where d.challenge_id = new.id) then
    for r in
      select id, want, per_week, weekdays, on_date from public.reminders
       where started_challenge_id = new.id and user_id = new.author_id and archived_at is null
    loop
      insert into public.reminder_done (reminder_id, user_id, challenge_id) values (r.id, new.author_id, new.id);
      -- Markierung wie routineLabel in der App: „Want n/Ziel“, n höchstens das Ziel. Das Ziel ist das geplante, ohne
      -- ausgesetzte Tage und Pausen dieser Woche (die rechnet nur die App); einmalige Aufgaben haben 1.
      select count(*) into v_done from public.reminder_done d where d.reminder_id = r.id and d.done_at >= v_week;
      v_goal := case when r.on_date is not null then 1 else coalesce(r.per_week, cardinality(r.weekdays), 1) end;
      v_label := upper(left(r.want, 1)) || substr(r.want, 2) || ' ' || least(v_done, v_goal) || '/' || v_goal;
      if new.routine_label is null then
        new.routine_label := left(v_label, 80);
      end if;
    end loop;
  end if;
  update public.reminders set started_challenge_id = null where started_challenge_id = new.id;
  return new;
end;
$$;
revoke all on function public.check_started_reminders() from public;

drop trigger if exists challenges_haken_mit_nachher on public.challenges;
create trigger challenges_haken_mit_nachher before update of finished_at on public.challenges
  for each row execute function public.check_started_reminders();
