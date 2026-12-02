-- „Auch in unserer Gruppe ‹Name› posten“ (Daria, 02.12.2026, Regel-Dokument „Modell: Gruppe, Schaufenster,
-- Visitenkarte“, S10): Ein Post des Schaufensters steht nur dann auch im Feed seiner Gruppe, wenn dieser Schalter beim
-- Posten an war. Er startet aus. Bisher stand jeder Post des Schaufensters dort (#740); diese Posts bleiben dort.
-- Läuft auch ein zweites Mal ohne Fehler.

alter table public.challenges add column if not exists in_group boolean not null default false;

-- Vorhandene Posts der Schaufenster bleiben im Feed ihrer Gruppe (nur beim ersten Lauf, solange noch keiner an ist)
update public.challenges c set in_group = true
 where c.showcase_id is not null
   and not exists (select 1 from public.challenges x where x.in_group);
