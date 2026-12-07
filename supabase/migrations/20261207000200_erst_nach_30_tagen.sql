-- Suchmaschinen erst nach 30 Tagen (Daria, 07.12.2026: „erst indizieren, wenn sie 30 Tage lang öffentlich standen“).
--
-- Anlass: Darias Visitenkarte stand kurz öffentlich, und ihre Angaben waren damit für Suchmaschinen lesbar. Was
-- kurz öffentlich ist, darf nie in einen Suchindex geraten.
--
-- * team_cards.public_since und showcases.public_since: seit wann die Karte bzw. das Schaufenster ohne Unterbrechung
--   öffentlich steht. Ein Trigger setzt den Zeitpunkt beim Einschalten und löscht ihn beim Ausschalten; jedes neue
--   Einschalten beginnt die 30 Tage von vorn.
-- * Wird beim Schaufenster eine Adresse, Mail oder Telefonnummer neu öffentlich (card_only verliert einen Eintrag),
--   beginnen die 30 Tage ebenfalls von vorn: Auch neu sichtbare Angaben dürfen nicht sofort in den Index.
-- * Eine Karte hängt an ihrem Schaufenster bzw. ihrer Gruppe: Wird das Schaufenster öffentlich oder die Gruppe
--   „Etwas exklusiver“, beginnen die 30 Tage für ihre Karten neu.
-- * public_index_erlaubt(art, kurzname): Die Website (api/s.mjs, api/indexnow.mjs) fragt vor „index“ hier nach.
--   Ohne diese Funktion (Migration nicht eingespielt) schreibt die Website „noindex“: im Zweifel nicht indizieren.
-- * Sitemap (public_showcase_slugs, public_person_card_slugs) nennt nur, was 30 Tage öffentlich steht.
--
-- Bestehende öffentliche Karten und Schaufenster beginnen heute bei null: Wir wissen nicht, ob sie ohne Unterbrechung
-- öffentlich standen.
--
-- Das Skript läuft auch ein zweites Mal ohne Fehler.

alter table public.team_cards add column if not exists public_since timestamptz;
alter table public.showcases add column if not exists public_since timestamptz;

update public.team_cards set public_since = now() where enabled and public_since is null;
update public.showcases set public_since = now() where visibility = 'public' and public_since is null;

-- Die 30 Tage an einer Stelle
create or replace function public.index_reif(p_since timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select p_since is not null and p_since <= now() - interval '30 days';
$$;

-- Karte: an = Zeitpunkt setzen (falls noch keiner), aus = löschen
create or replace function public.team_cards_public_since()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.enabled then
    new.public_since := null;
  elsif tg_op = 'INSERT' or not old.enabled or new.public_since is null then
    new.public_since := now();
  end if;
  return new;
end;
$$;
drop trigger if exists team_cards_public_since on public.team_cards;
create trigger team_cards_public_since before insert or update of enabled on public.team_cards
  for each row execute function public.team_cards_public_since();

-- Schaufenster: öffentlich = Zeitpunkt, sonst keiner; neu öffentliche Angaben beginnen von vorn
create or replace function public.showcases_public_since()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.visibility <> 'public' then
    new.public_since := null;
  elsif tg_op = 'INSERT' or old.visibility <> 'public' or new.public_since is null
     or not (old.card_only <@ new.card_only) or not (old.card_only_links <@ new.card_only_links) then
    new.public_since := now();
  end if;
  return new;
end;
$$;
drop trigger if exists showcases_public_since on public.showcases;
create trigger showcases_public_since before insert or update of visibility, card_only, card_only_links on public.showcases
  for each row execute function public.showcases_public_since();

-- Karten folgen ihrem Schaufenster und ihrer Gruppe
create or replace function public.showcases_public_since_karten()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.public_since is distinct from old.public_since and new.public_since is not null then
    update public.team_cards c set public_since = now() where c.showcase_id = new.id and c.enabled;
  end if;
  return null;
end;
$$;
revoke all on function public.showcases_public_since_karten() from public, anon, authenticated;
drop trigger if exists showcases_public_since_karten on public.showcases;
create trigger showcases_public_since_karten after update of public_since on public.showcases
  for each row execute function public.showcases_public_since_karten();

create or replace function public.groups_public_since_karten()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 'invite' and old.visibility <> 'invite' then
    update public.team_cards c set public_since = now() where c.group_id = new.id and c.enabled;
  end if;
  return null;
end;
$$;
revoke all on function public.groups_public_since_karten() from public, anon, authenticated;
drop trigger if exists groups_public_since_karten on public.groups;
create trigger groups_public_since_karten after update of visibility on public.groups
  for each row execute function public.groups_public_since_karten();

-- Darf diese Seite in den Suchindex? art = 'karte' (kiezcoins.de/karte/<kurzname>) oder 'schaufenster' (/s/<kurzname>)
create or replace function public.public_index_erlaubt(p_art text, p_slug text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_art
    when 'karte' then exists (
      select 1 from public.team_cards c
        left join public.showcases s on s.id = c.showcase_id
       where c.slug = lower(p_slug) and public.person_card_findable(c) and public.index_reif(c.public_since)
         and (s.id is null or public.index_reif(s.public_since)))
    when 'schaufenster' then exists (
      select 1 from public.showcases s
       where s.slug = lower(p_slug) and s.visibility = 'public' and public.showcase_online(s.id) and s.search_listing
         and public.index_reif(s.public_since))
    else false
  end;
$$;
revoke all on function public.public_index_erlaubt(text, text) from public;
grant execute on function public.public_index_erlaubt(text, text) to anon, authenticated;

-- Sitemap: wie 20261123000200 bzw. 20261202000800, nur mit den 30 Tagen
create or replace function public.public_showcase_slugs()
returns table (slug text, lastmod timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.slug,
         greatest(
           s.created_at,
           (select max(e.created_at) from public.showcase_events e where e.showcase_id = s.id),
           (select max(c.created_at) from public.challenges c
             where c.showcase_id = s.id and c.visibility = 'public' and c.group_id is null
               and c.status not in ('draft', 'deleted') and c.deleted_at is null)
         )
    from public.showcases s
   where s.visibility = 'public' and public.showcase_online(s.id) and s.search_listing
     and public.index_reif(s.public_since)
   order by 2 desc nulls last
   limit 5000;
$$;
revoke all on function public.public_showcase_slugs() from public;
grant execute on function public.public_showcase_slugs() to anon, authenticated;

create or replace function public.public_person_card_slugs()
returns table (slug text, lastmod timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.slug, c.updated_at
    from public.team_cards c
    left join public.showcases s on s.id = c.showcase_id
   where public.person_card_findable(c) and public.index_reif(c.public_since)
     and (s.id is null or public.index_reif(s.public_since))
   order by c.updated_at desc limit 5000;
$$;
revoke all on function public.public_person_card_slugs() from public;
grant execute on function public.public_person_card_slugs() to anon, authenticated;

-- Notaus (Migration 20261207000100): die neue Abfrage hängt an denselben Schaltern wie die Seiten selbst
do $$
begin
  if to_regclass('public.notaus') is not null then
    update public.notaus set pfade = array_append(pfade, '/rpc/public_index_erlaubt')
     where key in ('visitenkarte_oeffentlich', 'schaufenster_oeffentlich')
       and not ('/rpc/public_index_erlaubt' = any (pfade));
  end if;
end $$;
