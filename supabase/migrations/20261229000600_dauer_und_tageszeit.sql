-- Geschätzte Dauer und passende Tageszeit je Eintrag (Blatt I; Maria Arkadieff, 2026-12-29: „Hier kann ich nicht die
-- geschätzte Dauer angeben“, „Ebenso nicht die bevorzugte Tageszeit“, „im Formular beides anbieten“).
-- Dauer fest (nur `duration_min`) oder als Spanne (`duration_min` bis `duration_max`), in Minuten.
-- Tageszeit: keine, eine oder mehrere von morning, midday, evening.
-- Nur Erweiterung: Spalten ohne Pflicht, ältere Apps lesen und schreiben weiter wie bisher.

alter table public.reminders add column if not exists duration_min smallint;
alter table public.reminders add column if not exists duration_max smallint;
alter table public.reminders add column if not exists daytimes text[];

alter table public.reminders drop constraint if exists reminders_dauer;
alter table public.reminders add constraint reminders_dauer check (
  (duration_min is null or duration_min between 5 and 720)
  and (duration_max is null or (duration_min is not null and duration_max > duration_min and duration_max <= 720))
);

alter table public.reminders drop constraint if exists reminders_tageszeit;
alter table public.reminders add constraint reminders_tageszeit check (
  daytimes is null or daytimes <@ array['morning', 'midday', 'evening']::text[]
);
