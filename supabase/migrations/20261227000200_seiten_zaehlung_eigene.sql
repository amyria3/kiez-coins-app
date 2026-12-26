-- Eigene Besuche getrennt zählen (Maria Arkadieff, 26.12.2026: „Können wir dafür sorgen, dass dieser Computer
-- eigenständig gezählt wird?“). Anlass: Am 26.12. kamen die meisten Aufrufe der Café-Seite aus unseren eigenen Tests.
--
-- Neue Spalte eigen: true für Aufrufe von Geräten, die als eigenes Gerät markiert sind (einmal kiezcoins.de/…?eigenes-geraet
-- öffnen, gemerkt im Browser), und von automatisierten Browsern (navigator.webdriver, also Playwright-Tests). Die eigenen
-- Aufrufe bleiben erhalten, die Auswertung seiten_abspruenge zählt nur die übrigen. Weiterhin keine Kennung, kein Cookie:
-- gespeichert wird nur, ob ein Aufruf eigen war, als Teil der Tagessumme.

alter table public.seiten_zaehlung add column if not exists eigen boolean not null default false;
alter table public.seiten_zaehlung drop constraint if exists seiten_zaehlung_pkey;
alter table public.seiten_zaehlung add primary key (tag, seite, ziel, eigen);

-- Neue Fassung mit p_eigen; ältere, noch zwischengespeicherte Seiten rufen ohne p_eigen auf und zählen als Besuch
drop function if exists public.seite_zaehlen(text, text);
create or replace function public.seite_zaehlen(p_seite text, p_ziel text, p_eigen boolean default false)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if p_seite is null or p_ziel is null
     or p_seite !~ '^/(de|en)/[a-z-]{2,40}$'
     or p_ziel !~ '^(aufruf|(abschnitt|klick):[a-z0-9-]{1,40})$' then
    return;
  end if;
  -- Schutz gegen Fluten: höchstens 100 000 gezählte Ereignisse am Tag über alle Seiten
  if (select coalesce(sum(anzahl), 0) from public.seiten_zaehlung where tag = current_date) >= 100000 then
    return;
  end if;
  insert into public.seiten_zaehlung (tag, seite, ziel, eigen, anzahl)
  values (current_date, p_seite, p_ziel, coalesce(p_eigen, false), 1)
  on conflict (tag, seite, ziel, eigen) do update set anzahl = public.seiten_zaehlung.anzahl + 1;
end;
$$;

revoke all on function public.seite_zaehlen(text, text, boolean) from public;
grant execute on function public.seite_zaehlen(text, text, boolean) to anon, authenticated;

-- Auswertung nur aus echten Besuchen. Eigene Aufrufe: select * from public.seiten_zaehlung where eigen;
create or replace view public.seiten_abspruenge
with (security_invoker = true)
as
with summen as (
  select seite, ziel, sum(anzahl)::integer as anzahl from public.seiten_zaehlung where not eigen group by seite, ziel
)
select s.seite, s.ziel, s.anzahl,
       round(100.0 * s.anzahl / nullif(a.anzahl, 0), 1) as prozent_der_aufrufe
from summen s
left join summen a on a.seite = s.seite and a.ziel = 'aufruf'
order by s.seite, s.ziel = 'aufruf' desc, prozent_der_aufrufe desc nulls last;
revoke all on public.seiten_abspruenge from anon, authenticated;
