-- Alles, was ein Termin aus einem eingebundenen Kalender mitbringt (Maria Arkadieff, 2026-12-28: „Wir importieren alle
-- Informationen. Es sollen keine Informationen verloren gehen“). Bisher hielt routine_calendar_events nur Titel, Beginn,
-- Tag und Ort. Die Edge Function `kalender` (Aktion `sync`) schreibt jetzt auch Ende, Beschreibung, Link, Videoanruf,
-- Organisator:in, Teilnehmende, Kategorien, Wiederholung und alles Übrige. Felder wie in src/data/calendarDetails.ts.
--
-- Nur Erweiterung: Alle Spalten sind freiwillig oder haben einen Standard, nichts wird umbenannt oder entfernt, weil alte
-- iPhone-Versionen und die geplante App „KiezCoins Kalender“ dieselbe Datenbank lesen. Erst diese Migration, dann
-- `kalender` ausrollen; die alte `kalender` läuft mit der neuen Tabelle weiter.
--
-- Datenschutz: Beschreibung und Teilnehmende sind Angaben über andere Menschen. Die Tabelle bleibt wie bisher nur für den
-- Server lesbar (RLS an, keine Policy, keine Rechte für anon und authenticated); die App bekommt Termine nur über die
-- Edge Function, und dort nur aus den eigenen Kalendern. Geprüft in supabase/tests/termin_details.sql.

alter table public.routine_calendar_events
  -- Ende: bei Terminen mit Uhrzeit die Zeit, bei ganztägigen der Tag nach dem letzten Tag (wie DTEND im Kalender)
  add column if not exists ends_at timestamptz,
  add column if not exists end_day date,
  -- Beschreibung als Text (HTML aus Google und Outlook umgewandelt)
  add column if not exists description text,
  -- Adresse des Termins (iCal URL) und Link zum Videoanruf (Meet, Zoom, Teams …)
  add column if not exists url text,
  add column if not exists conference_url text,
  -- confirmed oder tentative; abgesagte Termine schreibt `kalender` gar nicht erst hierher
  add column if not exists status text,
  -- {name?, email?, link?} und [{name?, email?, link?, status?, role?, kind?}]
  add column if not exists organizer jsonb,
  add column if not exists attendees jsonb not null default '[]'::jsonb,
  add column if not exists categories text[] not null default '{}',
  -- Wiederholungsregel, wie sie im Kalender steht (RRULE)
  add column if not exists recurrence text,
  -- Alles Übrige: frei/belegt, Sichtbarkeit, Priorität, Erinnerungen, Anhänge, Farbe, Koordinaten, Zeitzone, angelegt,
  -- geändert, Kommentar, Kontakt, Ressourcen, Wiederholung in Teilen und unbekannte Angaben (extra)
  add column if not exists details jsonb not null default '{}'::jsonb;

do $$ begin
  alter table public.routine_calendar_events add constraint routine_calendar_events_details_check check (
    (ends_at is null or starts_at is not null)
    and (end_day is null or day is not null)
    and char_length(description) <= 20000
    and char_length(url) <= 2000
    and char_length(conference_url) <= 2000
    and status in ('confirmed', 'tentative')
    and (organizer is null or jsonb_typeof(organizer) = 'object')
    and jsonb_typeof(attendees) = 'array' and jsonb_array_length(attendees) <= 300
    and cardinality(categories) <= 50
    and char_length(recurrence) <= 500
    and jsonb_typeof(details) = 'object'
  );
exception when duplicate_object then null;
end $$;

comment on column public.routine_calendar_events.attendees is
  'Teilnehmende aus dem Kalender (ATTENDEE), personenbezogen: nur für den Server lesbar, nie per RLS freigeben';
comment on column public.routine_calendar_events.description is
  'Beschreibung aus dem Kalender, kann Angaben über andere enthalten: nur für den Server lesbar, nie per RLS freigeben';

-- Wie bisher: niemand außer dem Server
alter table public.routine_calendar_events enable row level security;
revoke all on public.routine_calendar_events from anon, authenticated;
