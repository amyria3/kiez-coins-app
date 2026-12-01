-- Sichtbarkeit „Auf Anfrage“ (Daria, 2026-12-01, Vorschlag „Schaufenster, Gruppe, Person“). Zwei Stufen:
-- * Alle (visibility 'public'): wie bisher.
-- * Auf Anfrage (visibility 'invite', bisher „Nur Eingeladene“): Name, Logo, Titelbild, Kiez und Kurztext sehen alle
--   Angemeldeten, auch in der Suche. Adresse, Kontakt, Services, Links, Öffnungszeiten, Impressum, AGB, Buchungs- und
--   Zahlungslinks sehen nur Team und angenommene Gäste (can_see_showcase), wie bisher schon Posts und Termine.
--
-- 1. showcase_details gibt die Angaben nur an die, die das Schaufenster sehen dürfen (wie showcase_private).
-- 2. Die Spalten dafür sind für authenticated und anon nicht mehr direkt lesbar. Ändern geht weiter (update-Rechte
--    bleiben). Das Web liest über public_showcase (security definer, nur 'public'), daran ändert sich nichts.
-- 3. Die Schaufenster-Suche findet auch Schaufenster „auf Anfrage“, ohne Punkt auf der Karte.
--
-- Reihenfolge: Erst die App mit `showcase_details` ausliefern (sie liest ohne die Funktion noch direkt), dann diese
-- Migration. Läuft auch mehrfach ohne Fehler.

create or replace function public.showcase_details(p_showcase uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.can_see_showcase(s.id) then jsonb_build_object(
    'services', s.services,
    'website', s.website,
    'links', s.links,
    'opening_hours', s.opening_hours,
    'imprint', s.imprint,
    'terms', s.terms,
    'booking_url', s.booking_url,
    'payment_links', s.payment_links
  ) else '{}'::jsonb end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_details(uuid) from public, anon;
grant execute on function public.showcase_details(uuid) to authenticated;

revoke select (services, website, links, opening_hours, imprint, terms, booking_url, payment_links)
  on public.showcases from anon, authenticated;

create or replace function public.schaufenster_suche(p_query text, p_limit int default 50)
returns table (id uuid, name text, slug text, logo_path text, kiez text, about text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  with q as (
    select '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select s.id, s.name, s.slug, s.logo_path, s.kiez, s.about,
         case when public.can_see_showcase(s.id) then s.lat::double precision end,
         case when public.can_see_showcase(s.id) then s.lng::double precision end
    from public.showcases s, q
   where (select auth.uid()) is not null
     and char_length(btrim(coalesce(p_query, ''))) >= 2
     and public.gruppen_feature('schaufenster', s.group_id)
     and (s.name ilike q.pattern or s.kiez ilike q.pattern or s.about ilike q.pattern)
   order by lower(s.name)
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.schaufenster_suche(text, int) from public, anon;
grant execute on function public.schaufenster_suche(text, int) to authenticated;
