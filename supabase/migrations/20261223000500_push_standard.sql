-- Benachrichtigungen ab Werk (Maria Arkadieff, 2026-12-23, Pins auf der Einstellungsseite: „per default an“ für
-- Nachrichten, Profilbild, Erinnerungen und Termine, Schubser vom Kater, Freundschaften und Einladungen, Schaufenster,
-- Neue Funktionen; „der rest per default AUS“).
--
-- Gilt nur für neue Konten (Spalten-Standard). Bestehende Konten behalten, was eingestellt ist.
-- `push_moderation` bleibt an: Den Schalter sehen nur Moderator:innen, er stand nicht auf ihrem Bild.
--
-- Läuft mehrfach ohne Fehler.

alter table public.profile_settings alter column push_comments set default false;
alter table public.profile_settings alter column push_mentions set default false;
alter table public.profile_settings alter column push_likes set default false;
alter table public.profile_settings alter column push_challenges set default false;
alter table public.profile_settings alter column push_groups set default false;
alter table public.profile_settings alter column push_crosspost set default false;
alter table public.profile_settings alter column push_message_preview set default false;
