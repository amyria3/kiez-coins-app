-- Tester:innen für den geschlossenen Test bei Google Play (Daria, 03.12.2026).
-- Google lässt eine App von Privatpersonen erst in den Play Store, wenn mindestens 12 Menschen sie 14 Tage lang
-- im geschlossenen Test hatten. Zum Test kommt nur, wessen Google-Mailadresse in der Play Console eingetragen ist.
-- Die Seite kiezcoins.de/de/support-by-testing (und /en/…) sammelt diese Adressen.
--
-- Die Tabelle ist von außen weder lesbar noch beschreibbar (RLS an, keine Policy). Die Seite schreibt nur über
-- play_tester_eintragen und liest nur die Zahl über play_tester_zahl. Die Adressen sieht Daria im Table Editor.

create table if not exists public.play_testers (
  id bigint generated always as identity primary key,
  email text not null,
  sprache text not null default 'de' check (sprache in ('de', 'en')),
  created_at timestamptz not null default now(),
  -- in der Play Console eingetragen (von Hand setzen)
  eingetragen_at timestamptz
);
create unique index if not exists play_testers_email_key on public.play_testers (lower(email));
alter table public.play_testers enable row level security;
revoke all on table public.play_testers from anon, authenticated;

-- Antwort: 'neu', 'schon_da'. Fehler mit Grund: 'ungueltig' (keine Mailadresse), 'zu_viele' (Schutz gegen Fluten).
create or replace function public.play_tester_eintragen(p_email text, p_sprache text default 'de')
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then
    raise exception 'ungueltig' using errcode = '22023';
  end if;
  if exists (select 1 from public.play_testers where lower(email) = v_email) then
    return 'schon_da';
  end if;
  if (select count(*) from public.play_testers where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'zu_viele' using errcode = '54000';
  end if;
  insert into public.play_testers (email, sprache)
  values (v_email, case when p_sprache = 'en' then 'en' else 'de' end)
  on conflict do nothing;
  return 'neu';
end;
$$;

-- Nur die Zahl, keine Adressen
create or replace function public.play_tester_zahl()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.play_testers;
$$;

revoke all on function public.play_tester_eintragen(text, text) from public;
revoke all on function public.play_tester_zahl() from public;
grant execute on function public.play_tester_eintragen(text, text) to anon, authenticated;
grant execute on function public.play_tester_zahl() to anon, authenticated;
