-- Angaben der Visitenkarte aus dem Schaufenster übernehmen (Daria, 2026-12-02: „Ich könnte hier jetzt auch, wenn ich
-- wollte, die Daten aus dem Schaufenster nicht übernehmen“; Antwort auf „sofort oder mit der Entkopplung“: „Beides“).
--
-- Ein Schalter je Personenkarte, wie für die Entkopplung festgelegt:
-- * An: Die Karte übernimmt Name, Mail, Telefon, Links und Logo des Schaufensters und gleicht sie ab. Ändern lassen sie
--   sich dann nur im Schaufenster. Technisch steht der Name als Kopie in der Karte (ein Trigger hält ihn gleich), Mail,
--   Telefon, Foto und eigene Links bleiben leer. Leere Angaben füllt jede Anzeige schon heute aus dem Schaufenster
--   (cardContact in src/data/teamCard.mjs, Logo statt Foto), so bleibt der Abgleich ohne zweite Kopie.
-- * Aus: Die Daten bleiben stehen und lassen sich frei ändern. Beim Ausschalten schreibt die Datenbank Mail und Telefon
--   des Schaufensters in die Karte, damit nichts verschwindet. Logo und Links des Schaufensters stehen ohnehin auf der
--   Karte, sie werden nicht kopiert (sonst stünden die Links doppelt).
-- Rolle und Kurzname gehören immer der Person.
--
-- Später, wenn die Karte ohne Schaufenster kommt, bleibt derselbe Schalter: Er zeigt dann auf das gewählte
-- Schaufenster statt auf das, zu dem die Karte gehört.
--
-- Das Skript läuft auch ein zweites Mal ohne Fehler.

alter table public.team_cards add column if not exists from_showcase boolean not null default false;
grant select (from_showcase) on public.team_cards to authenticated;

-- Vor jedem Schreiben: Ist der Abgleich an, gelten die Angaben des Schaufensters. Wird er ausgeschaltet, bleiben
-- Mail und Telefon als eigene Angaben stehen.
create or replace function public.team_cards_from_showcase()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  s public.showcases;
begin
  if new.user_id is null then
    new.from_showcase := false;
    return new;
  end if;
  select * into s from public.showcases where id = new.showcase_id;
  if new.from_showcase then
    new.name := left(btrim(s.name), 60);
    new.email := null;
    new.phone := null;
    new.photo_path := null;
    new.links := '{}';
  elsif tg_op = 'UPDATE' and old.from_showcase then
    new.email := coalesce(new.email, nullif(lower(btrim(coalesce(s.email, ''))), ''));
    new.phone := coalesce(new.phone, nullif(btrim(coalesce(s.phone, '')), ''));
    -- Nur übernehmen, was die Regeln der Karte erfüllt
    if new.email is not null and (char_length(new.email) > 254 or new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
      new.email := null;
    end if;
    if new.phone is not null and new.phone !~ '^\+?[0-9 ()/-]{5,30}$' then
      new.phone := null;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.team_cards_from_showcase() from public, anon, authenticated;
drop trigger if exists team_cards_from_showcase on public.team_cards;
create trigger team_cards_from_showcase before insert or update on public.team_cards
  for each row execute function public.team_cards_from_showcase();

-- Neuer Name des Schaufensters: Karten mit Abgleich folgen
create or replace function public.team_cards_follow_showcase()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.team_cards c set name = left(btrim(new.name), 60), updated_at = now()
   where c.showcase_id = new.id and c.from_showcase and c.user_id is not null;
  return new;
end;
$$;
revoke all on function public.team_cards_follow_showcase() from public, anon, authenticated;
drop trigger if exists team_cards_follow_showcase on public.showcases;
create trigger team_cards_follow_showcase after update of name on public.showcases
  for each row when (old.name is distinct from new.name)
  execute function public.team_cards_follow_showcase();

-- Schalter der eigenen Karte. Gibt die Karte zurück wie save_team_card.
create or replace function public.set_team_card_from_showcase(p_showcase uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.team_cards;
begin
  update public.team_cards c set from_showcase = coalesce(p_on, false), updated_at = now()
   where c.showcase_id = p_showcase and c.user_id = (select auth.uid())
  returning * into v_row;
  if not found then
    raise exception 'Leg zuerst Deine Karte an, dann lässt sich der Abgleich einschalten.' using errcode = 'P0001', hint = 'no_card';
  end if;
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.set_team_card_from_showcase(uuid, boolean) from public, anon;
grant execute on function public.set_team_card_from_showcase(uuid, boolean) to authenticated;
