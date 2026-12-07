-- Eigene Fragen von der Seite kiezcoins.de/de/faq (und /en/faq), Daria, 07.12.2026: unten auf der FAQ-Seite
-- „Eigene Frage stellen“. Häufige Fragen kommen in die Liste der Seite (scripts/site/faq.mjs).
--
-- Die Tabelle ist von außen weder lesbar noch beschreibbar (RLS an, keine Policy), wie play_testers. Die Seite schreibt
-- nur über faq_frage_einreichen. Die Fragen sieht Daria im Table Editor; `beantwortet_at` setzt sie von Hand.

create table if not exists public.faq_fragen (
  id bigint generated always as identity primary key,
  frage text not null check (length(frage) between 5 and 1000),
  -- nur, wenn die Person eine Antwort möchte
  email text,
  sprache text not null default 'de' check (sprache in ('de', 'en')),
  created_at timestamptz not null default now(),
  beantwortet_at timestamptz
);
alter table public.faq_fragen enable row level security;
revoke all on table public.faq_fragen from anon, authenticated;

-- Antwort: 'neu'. Fehler mit Grund: 'zu_kurz', 'ungueltig' (Mailadresse), 'zu_viele' (Schutz gegen Fluten).
create or replace function public.faq_frage_einreichen(p_frage text, p_email text default null, p_sprache text default 'de')
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_frage text := btrim(coalesce(p_frage, ''));
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if length(v_frage) < 5 then
    raise exception 'zu_kurz' using errcode = '22023';
  end if;
  if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$') then
    raise exception 'ungueltig' using errcode = '22023';
  end if;
  if (select count(*) from public.faq_fragen where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'zu_viele' using errcode = '54000';
  end if;
  insert into public.faq_fragen (frage, email, sprache)
  values (left(v_frage, 1000), v_email, case when p_sprache = 'en' then 'en' else 'de' end);
  return 'neu';
end;
$$;

revoke all on function public.faq_frage_einreichen(text, text, text) from public;
grant execute on function public.faq_frage_einreichen(text, text, text) to anon, authenticated;
