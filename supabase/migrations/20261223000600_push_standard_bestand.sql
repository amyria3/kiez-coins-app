-- Bestehende Konten auf die Standards von 20261223000500_push_standard umstellen (Maria Arkadieff, 2026-12-23:
-- „ja, bestehende Konten umstellen“). Überschreibt die bisherige Einstellung aller Konten, einmalig.
--
-- Aus: Kommentare, Erwähnungen, Likes und Lob, Challenges und Rätsel, Deine Gruppen, Weiterposten, Textvorschau.
-- Die übrigen Schalter bleiben, wie sie sind.
--
-- Läuft mehrfach ohne Fehler (setzt jedes Mal wieder auf aus, also nur einmal ausführen).

update public.profile_settings
   set push_comments = false,
       push_mentions = false,
       push_likes = false,
       push_challenges = false,
       push_groups = false,
       push_crosspost = false,
       push_message_preview = false;
