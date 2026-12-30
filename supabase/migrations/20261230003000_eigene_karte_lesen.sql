-- Eigene Visitenkarten wieder lesbar (Maria Arkadieff, 30.12.2026, Hinweis „Schon zu jeder Gruppe“ in „Deine Visitenkarten“).
--
-- loadMyCards und loadMyCard lesen die eigenen Karten mit `hidden` und `hidden_links` (20261202000800). Seit
-- 20261201000800 hat `authenticated` nur Leserechte auf einzelne Spalten; für diese beiden fehlte die Freigabe. Die
-- Datenbank antwortete deshalb mit 403, die App hielt das für eine fehlende Migration und zeigte keine eigene Karte.
-- Welche Zeilen jemand sieht, regelt weiter die Richtlinie team_cards_select (eigene Karte, Gründer:in des Schaufensters).
grant select (hidden, hidden_links) on public.team_cards to authenticated;
