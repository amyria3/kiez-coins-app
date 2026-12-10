-- Rätsel: Raten als öffentlicher Kommentar (Maria Arkadieff, 10.12.2026: „Lösungen einfach als öffentliche
-- Kommentare abschicken“).
--
-- Ein falscher Versuch ist ein gewöhnlicher Kommentar (die App schreibt ihn erst, nachdem solve_riddle „falsch“ gesagt
-- hat). Ein richtiger darf nicht im Klartext stehen, sonst wäre das Rätsel für alle anderen verraten: Dafür gibt es
-- den Kommentar „Gelöst!“ mit riddle_solved = true. Den Text setzt die Datenbank selbst, schreiben darf ihn nur, wer
-- das Rätsel laut riddle_guesses gelöst hat, und nur einmal je Rätsel. Kommentare lassen sich nicht bearbeiten (keine
-- Update-Regel), deshalb genügt die Prüfung beim Einfügen.
--
-- Läuft auch zweimal ohne Fehler.

alter table public.comments add column if not exists riddle_solved boolean not null default false;
grant insert (riddle_solved) on public.comments to authenticated;

create unique index if not exists comments_riddle_solved_once
  on public.comments (challenge_id, author_id) where riddle_solved;

create or replace function public.check_riddle_solved_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.riddle_solved then
    if not exists (
      select 1 from public.riddle_guesses g
       where g.challenge_id = new.challenge_id and g.user_id = new.author_id and g.solved_at is not null
    ) then
      raise exception 'Erst das Rätsel lösen.' using errcode = 'P0001', hint = 'riddle_not_solved';
    end if;
    new.body := 'Gelöst!';
    new.image_path := null;
    new.reply_to_id := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.check_riddle_solved_comment() from public, anon, authenticated;

drop trigger if exists comments_riddle_solved on public.comments;
create trigger comments_riddle_solved
  before insert on public.comments
  for each row execute function public.check_riddle_solved_comment();
