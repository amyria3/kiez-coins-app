-- Nachrichten-Mitteilungen mit oder ohne Vorschau und Profilbild (Maria Arkadieff, 23.12.2026: „Wir brauchen eine
-- Einstellung: Benachrichtigungen (Chat) mit Vorschau oder ohne und mit Bild oder ohne“).
--
-- * `push_message_preview`: an → die Mitteilung zeigt den Anfang der Nachricht; aus → nur „Neue Nachricht“. Der Name
--   der Absender:in steht in beiden Fällen im Titel.
-- * `push_message_avatar`: an → das Profilbild der Absender:in (iPhone, Notification Service Extension); aus → das
--   App-Symbol wie bei allen anderen Mitteilungen.
-- * Beide ab Werk an, so wie Nachrichten-Mitteilungen bisher aussahen. Die Schalter stehen in der App unter
--   Benachrichtigungen › Nachrichten. Die Edge Function `push` liest sie beim Verschicken; `queue_push` bleibt, wie sie ist.
--
-- Läuft auch mehrfach ohne Fehler.
alter table public.profile_settings add column if not exists push_message_preview boolean not null default true;
alter table public.profile_settings add column if not exists push_message_avatar boolean not null default true;
