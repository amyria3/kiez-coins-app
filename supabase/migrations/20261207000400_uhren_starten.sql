-- Uhren je Angabe starten (Nachtrag zu 20261207000300, 07.12.2026): Dort setzte der Nachtrag nur index_since auf '{}',
-- das weckt den Trigger nicht. Jetzt steht eine Trigger-Spalte im SET, so beginnen die 30 Tage für alle öffentlichen
-- Angaben heute. public_since (Seite) bleibt, wie es ist. Läuft auch ein zweites Mal ohne Fehler.
update public.showcases set index_since = '{}'::jsonb, visibility = visibility;
update public.team_cards set index_since = '{}'::jsonb, enabled = enabled;
