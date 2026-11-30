-- Antworten auf die Fragen des Katers nach dem Befinden (Termine von heute, „Okay“ zu den Vorhaben), damit eine
-- beantwortete Frage auch auf anderen Geräten nicht wieder kommt (Daria, 2026-11-30). Nur Erinnerungs-IDs, keine
-- weitere Gesundheitsangabe; es gelten dieselben Regeln wie fürs Befinden.
alter table public.routine_moods add column if not exists answers text[] not null default '{}';
