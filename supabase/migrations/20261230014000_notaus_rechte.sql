-- Rechte auf public.notaus wie in 20261207000100_notaus gedacht (2026-12-30). Live hatten anon und authenticated alle
-- Tabellenrechte (Standard von Supabase für neue Tabellen), die Migration damals gab nur zusätzlich select und
-- update (abgeschaltet, grund). RLS ließ trotzdem nur Moderation umlegen; das hier ist die zweite Sicherung, und der
-- Test supabase/tests/notaus.sql prüft genau sie. Entzieht Rechte: erst nach Marias Ja.
revoke all on public.notaus from anon, authenticated;
grant select on public.notaus to anon, authenticated;
grant update (abgeschaltet, grund) on public.notaus to authenticated;
