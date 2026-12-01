-- Lange Texte auf mehrere Posts verteilen (Daria, 01.12.2026): Ein Text-Post hat weiter höchstens 10 Blätter. Schreibt
-- jemand weiter, legt die App mehrere Posts an, Teil 1 bis höchstens Teil 5. Jeder Teil kennt seine Nummer, die Zahl
-- der Teile und den nächsten Teil, damit das letzte Blatt „Weiter in Teil 2“ zeigen kann.
--
-- 1. Spalten `series_part`, `series_count`, `next_part_id`. Alle leer bei einem gewöhnlichen Post.
-- 2. `pages`: Ein Entwurf darf bis zu 50 Blätter haben (der ganze Text, aufgeteilt erst beim Veröffentlichen).
--    Veröffentlicht bleibt es bei 1 bis 10 Blättern und höchstens 8000 Zeichen.
-- 3. Der nächste Teil muss ein Post derselben Person sein. Wird er endgültig gelöscht, fällt nur der Verweis weg.
-- Läuft auch mehrfach ohne Fehler.

-- 1.
alter table public.challenges add column if not exists series_part smallint;
alter table public.challenges add column if not exists series_count smallint;
alter table public.challenges add column if not exists next_part_id uuid references public.challenges (id) on delete set null;

alter table public.challenges drop constraint if exists challenges_series_check;
alter table public.challenges add constraint challenges_series_check check (
  (series_part is null and series_count is null and next_part_id is null)
  or (
    pages is not null
    and series_count between 2 and 5
    and series_part between 1 and series_count
  )
);

create index if not exists challenges_next_part_id_idx on public.challenges (next_part_id) where next_part_id is not null;

-- 2. Stand 20261107000100, Entwürfe bis 50 Blätter
alter table public.challenges drop constraint if exists challenges_pages_check;
alter table public.challenges add constraint challenges_pages_check check (
  pages is null
  or (
    type = 'photo'
    and (
      (status = 'draft' and cardinality(pages) between 1 and 50 and char_length(array_to_string(pages, '')) <= 40000)
      or (cardinality(pages) between 1 and 10 and char_length(array_to_string(pages, '')) <= 8000)
    )
    and (status = 'draft' or char_length(btrim(array_to_string(pages, ''))) >= 1)
  )
);

-- 3.
create or replace function public.check_next_part()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.next_part_id is not null and not exists (
    select 1 from public.challenges c where c.id = new.next_part_id and c.author_id = new.author_id and c.pages is not null
  ) then
    raise exception 'Der nächste Teil gehört nicht zu diesem Text.' using errcode = 'P0001', hint = 'next_part_invalid';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_next_part() from public, anon, authenticated;

drop trigger if exists challenges_check_next_part on public.challenges;
create trigger challenges_check_next_part
  before insert or update of next_part_id on public.challenges
  for each row when (new.next_part_id is not null)
  execute function public.check_next_part();

-- Spalten im eigenen Entwurf ändern dürfen wie die anderen (Policy „Eigenen Entwurf bearbeiten“)
grant update (series_part, series_count, next_part_id) on public.challenges to authenticated;
