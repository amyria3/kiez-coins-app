-- Mitteilungen in der Sprache des Geräts (Maria Arkadieff, 2026-12-23: „Jede Mitteilung kommt in der Sprache der
-- Person“). Plan: Documentation, kiez-coins/offen/2026-12-23_offen_push-sprache.md.
--
-- * Spalte `push_subscriptions.lang`: Sprache der App auf diesem Gerät (de, en, fr, uk, ru, ar, he). Leer heißt
--   Deutsch. Je Gerät und nicht je Konto, damit zwei Geräte in zwei Sprachen jeweils ihre eigene bekommen.
-- * `set_push_language(endpoint, lang)`: Die App meldet die Sprache beim Start, nach dem Anmelden für Push und bei
--   jedem Sprachwechsel. Sie gilt für alle Konten auf dem Gerät (ein Endpoint je Gerät), setzen darf sie nur, wer
--   selbst einen Eintrag mit diesem Endpoint hat.
-- * Die SQL-Funktionen bauen Titel und Text weiter auf Deutsch; die Edge Function `push` übersetzt beim Versand
--   (supabase/functions/push/texte.ts). Darum ändert sich an `queue_push` und den Auslösern nichts.
--
-- Danach die Edge Function `push` neu ausrollen. Läuft mehrfach ohne Fehler.

alter table public.push_subscriptions add column if not exists lang text;
alter table public.push_subscriptions drop constraint if exists push_subscriptions_lang_check;
alter table public.push_subscriptions add constraint push_subscriptions_lang_check
  check (lang is null or lang in ('de', 'en', 'fr', 'uk', 'ru', 'ar', 'he'));

create or replace function public.set_push_language(p_endpoint text, p_lang text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Melde Dich zuerst an.' using errcode = 'P0001'; end if;
  -- Unbekannte Sprache: nichts tun, dann bleibt die bisherige
  if p_lang is null or p_lang not in ('de', 'en', 'fr', 'uk', 'ru', 'ar', 'he') then return; end if;
  if not exists (select 1 from public.push_subscriptions s where s.endpoint = p_endpoint and s.user_id = auth.uid()) then
    return;
  end if;
  update public.push_subscriptions
     set lang = p_lang
   where endpoint = p_endpoint and lang is distinct from p_lang;
end;
$$;
revoke execute on function public.set_push_language(text, text) from public, anon;
grant execute on function public.set_push_language(text, text) to authenticated;
