-- Suchmaschinen: 30 Tage je Angabe (Daria, 07.12.2026: „pro Einstellung“; „habe ich mein Telefon zuerst eingetragen,
-- dann nach 15 Tagen auf ‚Im Web verbergen‘ gestellt, erscheint sie nicht bei Google oder anderen Suchmaschinen“).
--
-- Baut auf 20261207000200_erst_nach_30_tagen auf. Dort hatte die ganze Seite eine Uhr: Wurde eine Angabe neu
-- öffentlich, flog das ganze Schaufenster für 30 Tage aus dem Index. Jetzt hat jede Angabe ihre eigene Uhr:
--
-- * showcases.index_since / team_cards.index_since (jsonb): je Angabe der Zeitpunkt, seit dem sie ohne Unterbrechung
--   öffentlich steht. Schlüssel: 'address', 'email', 'phone', 'google' (Schalter „Bei Google finden lassen“) und
--   'link:<adresse>' für jeden Link.
-- * Ausgeblendet, leer oder Schaufenster nicht „Demokratisch“: Schlüssel weg, die Uhr steht auf null.
-- * Wieder öffentlich oder neuer Wert (andere Nummer, andere Adresse): Uhr beginnt von vorn.
-- * Die Seite selbst bleibt an public_since (Stufe bzw. Karte an) gebunden, „Bei Google finden lassen“ zählt ebenfalls
--   30 Tage. Eine neu öffentliche Angabe nimmt die Seite nicht mehr aus dem Index, nur diese Angabe fehlt dort.
-- * public_index_angaben(art, kurzname): welche Angaben Suchmaschinen sehen dürfen. Die Website (api/s.mjs) lässt die
--   übrigen in der Fassung für Suchmaschinen weg. Ohne diese Funktion fehlen dort alle Angaben: im Zweifel nichts.
--
-- Bestehende öffentliche Angaben beginnen heute bei null. Das Skript läuft auch ein zweites Mal ohne Fehler.

alter table public.showcases add column if not exists index_since jsonb not null default '{}'::jsonb;
alter table public.team_cards add column if not exists index_since jsonb not null default '{}'::jsonb;

-- Eine Uhr fortschreiben: öffentlich und Wert gleich = bleibt, öffentlich und neu = jetzt, sonst weg
create or replace function public.index_uhr(p_uhren jsonb, p_key text, p_oeffentlich boolean, p_neu boolean)
returns jsonb language sql stable set search_path = '' as $$
  select case
    when not p_oeffentlich then p_uhren - p_key
    when p_neu or not (p_uhren ? p_key) then p_uhren || jsonb_build_object(p_key, now())
    else p_uhren
  end;
$$;

-- Links: Uhr je öffentlichem Link, übrige Link-Uhren weg
create or replace function public.index_uhren_links(p_uhren jsonb, p_links text[], p_versteckt text[], p_alle_aus boolean)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce((select jsonb_object_agg(k, v) from jsonb_each(p_uhren) e(k, v) where k not like 'link:%'), '{}'::jsonb)
      || coalesce((
           select jsonb_object_agg('link:' || l, coalesce(p_uhren -> ('link:' || l), to_jsonb(now())))
             from unnest(coalesce(p_links, '{}')) l
            where not p_alle_aus and nullif(trim(l), '') is not null and not (l = any (coalesce(p_versteckt, '{}')))
         ), '{}'::jsonb);
$$;

-- Schaufenster: Seite (public_since) nur noch an der Stufe; Angaben mit eigener Uhr
create or replace function public.showcases_public_since()
returns trigger language plpgsql set search_path = '' as $$
declare
  offen boolean := new.visibility = 'public';
  f text;
  wert text;
  alt text;
begin
  if not offen then
    new.public_since := null;
  elsif tg_op = 'INSERT' or old.visibility <> 'public' or new.public_since is null then
    new.public_since := now();
  end if;

  new.index_since := coalesce(new.index_since, '{}'::jsonb);
  foreach f in array array['address', 'email', 'phone'] loop
    wert := nullif(trim(case f when 'address' then new.address when 'email' then new.email else new.phone end), '');
    alt := case when tg_op = 'INSERT' then null
                else nullif(trim(case f when 'address' then old.address when 'email' then old.email else old.phone end), '') end;
    new.index_since := public.index_uhr(new.index_since, f,
      offen and wert is not null and not (f = any (coalesce(new.card_only, '{}'))),
      wert is distinct from alt);
  end loop;
  new.index_since := public.index_uhr(new.index_since, 'google', offen and coalesce(new.search_listing, true), false);
  new.index_since := public.index_uhren_links(new.index_since, new.links, new.card_only_links, not offen);
  return new;
end;
$$;
drop trigger if exists showcases_public_since on public.showcases;
create trigger showcases_public_since before insert or update of visibility, card_only, card_only_links, address, email, phone, links, search_listing
  on public.showcases for each row execute function public.showcases_public_since();

-- Karten: Mail und Telefon bekommen Suchmaschinen nie (api/s.mjs), deshalb nur Links mit eigener Uhr
create or replace function public.team_cards_public_since()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.enabled then
    new.public_since := null;
  elsif tg_op = 'INSERT' or not old.enabled or new.public_since is null then
    new.public_since := now();
  end if;
  new.index_since := public.index_uhren_links(coalesce(new.index_since, '{}'::jsonb), new.links, new.hidden_links, not new.enabled);
  return new;
end;
$$;
drop trigger if exists team_cards_public_since on public.team_cards;
create trigger team_cards_public_since before insert or update of enabled, links, hidden_links on public.team_cards
  for each row execute function public.team_cards_public_since();

-- Heute bei null beginnen: Die Spalte im SET weckt den Trigger, der die Uhren füllt (public_since bleibt)
update public.showcases set index_since = '{}'::jsonb, visibility = visibility;
update public.team_cards set index_since = '{}'::jsonb, enabled = enabled;

-- Seite im Index: Stufe 30 Tage und „Bei Google finden lassen“ 30 Tage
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
         and public.index_reif(s.public_since) and public.index_reif((s.index_since ->> 'google')::timestamptz))
    else false
  end;
$$;
revoke all on function public.public_index_erlaubt(text, text) from public;
grant execute on function public.public_index_erlaubt(text, text) to anon, authenticated;

-- Welche Angaben dürfen Suchmaschinen sehen? Schlüssel wie oben; nur, was 30 Tage ohne Unterbrechung öffentlich steht
create or replace function public.public_index_angaben(p_art text, p_slug text)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(e.key order by e.key), '{}')
    from (
      select s.index_since as uhren from public.showcases s
       where p_art = 'schaufenster' and s.slug = lower(p_slug) and s.visibility = 'public'
      union all
      select c.index_since from public.team_cards c
       where p_art = 'karte' and c.slug = lower(p_slug) and public.person_card_findable(c)
    ) x
    cross join lateral jsonb_each_text(x.uhren) e
   where e.key <> 'google' and public.index_reif(e.value::timestamptz);
$$;
revoke all on function public.public_index_angaben(text, text) from public;
grant execute on function public.public_index_angaben(text, text) to anon, authenticated;

-- Sitemap: Schaufenster erst, wenn auch „Bei Google finden lassen“ 30 Tage an ist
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
     and public.index_reif(s.public_since) and public.index_reif((s.index_since ->> 'google')::timestamptz)
   order by 2 desc nulls last
   limit 5000;
$$;
revoke all on function public.public_showcase_slugs() from public;
grant execute on function public.public_showcase_slugs() to anon, authenticated;

-- Notaus (Migration 20261207000100): die neue Abfrage hängt an denselben Schaltern wie die Seiten selbst
do $$
begin
  if to_regclass('public.notaus') is not null then
    update public.notaus set pfade = array_append(pfade, '/rpc/public_index_angaben')
     where key in ('visitenkarte_oeffentlich', 'schaufenster_oeffentlich')
       and not ('/rpc/public_index_angaben' = any (pfade));
  end if;
end $$;
