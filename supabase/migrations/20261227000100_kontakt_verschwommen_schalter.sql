-- Schalter „Adresse, Mail und Telefon verschwommen zeigen“ je Schaufenster (Maria Arkadieff, 26.12.2026: „Wir müssen
-- die Möglichkeit geben, diesen Schutz auszuschalten und das für Kleinstbetriebe per default ausmachen“).
--
-- Seit 07.12.2026 stehen Adresse, Mail und Telefon in der App verschwommen da (Veiled); ein Tipp zeigt und kopiert sie.
-- Für ein Café ist das eher hinderlich. An (Standard) bleibt alles wie bisher; der Anmeldeweg für Geschäfte legt das
-- Schaufenster mit „aus“ an (createShowcase forBusiness). Lesen dürfen alle, die das Schaufenster sehen dürfen (RLS der
-- Zeile gilt weiter), ändern wie bei den übrigen Schaltern nur, wer das Schaufenster bearbeiten darf (Update-Policy).

alter table public.showcases add column if not exists contact_veiled boolean not null default true;

grant select (contact_veiled), update (contact_veiled) on public.showcases to authenticated;
