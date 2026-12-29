-- Sehr wichtige Frist (Blatt F; Maria Arkadieff, 2026-12-28: „sehr wichtige Deadlines markieren“, „einfach roten Punkt“;
-- 2026-12-29: Kalender so, wie in den Mockups festgelegt). Je Eintrag ein Schalter, im Kalender als roter Punkt.
-- Nur Erweiterung: Spalte mit Standardwert, ältere Apps lesen und schreiben weiter wie bisher.

alter table public.reminders add column if not exists important boolean not null default false;
