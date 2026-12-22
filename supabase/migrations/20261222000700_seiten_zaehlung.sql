-- Anonyme Zählung auf den Themenseiten von kiezcoins.de (Maria Arkadieff, 22.12.2026: „damit wir wissen, auf welcher
-- Höhe / bei welchem Text Leute abspringen“; gewählt: eigene anonyme Zählung statt fremder Analyse-Werkzeuge).
--
-- Gespeichert werden nur Summen je Tag, Seite und Ziel: kein Cookie, keine Kennung, keine IP-Adresse, keine Uhrzeit.
-- Einzelne Besuche lassen sich daraus nicht zusammensetzen. Ziele:
--   aufruf                  Seite geöffnet
--   abschnitt:<name>        Abschnitt ins Bild gescrollt (je Besuch höchstens einmal)
--   klick:<name>            Knopf oder Frage angetippt
-- Schreiben nur über seite_zaehlen (Webseite, Schlüssel publishable), lesen nur im SQL-Editor oder über die Ansicht
-- seiten_abspruenge.

create table if not exists public.seiten_zaehlung (
  tag date not null default current_date,
  seite text not null check (seite ~ '^/(de|en)/[a-z-]{2,40}$'),
  ziel text not null check (ziel ~ '^(aufruf|(abschnitt|klick):[a-z0-9-]{1,40})$'),
  anzahl integer not null default 0 check (anzahl >= 0),
  primary key (tag, seite, ziel)
);
alter table public.seiten_zaehlung enable row level security;
revoke all on table public.seiten_zaehlung from anon, authenticated;

create or replace function public.seite_zaehlen(p_seite text, p_ziel text)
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
  insert into public.seiten_zaehlung (tag, seite, ziel, anzahl)
  values (current_date, p_seite, p_ziel, 1)
  on conflict (tag, seite, ziel) do update set anzahl = public.seiten_zaehlung.anzahl + 1;
end;
$$;

revoke all on function public.seite_zaehlen(text, text) from public;
grant execute on function public.seite_zaehlen(text, text) to anon, authenticated;

-- Auswertung: Anteil der Aufrufe, die einen Abschnitt erreicht oder einen Knopf angetippt haben, je Seite, seit dem
-- ersten Tag. Abfrage: select * from public.seiten_abspruenge where seite = '/de/to-do-liste-app';
create or replace view public.seiten_abspruenge
with (security_invoker = true)
as
with summen as (
  select seite, ziel, sum(anzahl)::integer as anzahl from public.seiten_zaehlung group by seite, ziel
)
select s.seite, s.ziel, s.anzahl,
       round(100.0 * s.anzahl / nullif(a.anzahl, 0), 1) as prozent_der_aufrufe
from summen s
left join summen a on a.seite = s.seite and a.ziel = 'aufruf'
order by s.seite, s.ziel = 'aufruf' desc, prozent_der_aufrufe desc nulls last;
revoke all on public.seiten_abspruenge from anon, authenticated;
