-- Der Reiter bestimmt das Publikum (Daria, 2026-12-01): Wer im Kiez postet, postet nur in den Kiez (local_only),
-- wer in „Überall“ postet, erreicht alle. Der 5-km-Schalter beim Posten ist weg.
-- local_only blendet einen Post nur im Feed „Überall“ aus. Eine öffentliche Seite kiezcoins.de/c/<id> und Weiterposten
-- bleiben möglich, sonst gingen sie für die meisten Posts verloren. Gilt für share_challenge, shared_post und Weiterposten.
-- Voraussetzung: 20261128000300_exklusive_schaufenster_ohne_seite.sql. Läuft auch mehrfach ohne Fehler.

create or replace function public.can_have_share_page(c public.challenges)
returns boolean
language sql
stable
set search_path = ''
as $$
  select c.visibility = 'public' and c.group_id is null
     and not coalesce(c.very_private, false)
     and c.status not in ('draft', 'deleted')
     and not exists (select 1 from public.profiles p where p.id = c.author_id and p.banned_at is not null)
     and not exists (select 1 from public.showcases s where s.id = c.showcase_id and s.visibility <> 'public');
$$;
revoke execute on function public.can_have_share_page(public.challenges) from public, anon, authenticated;
