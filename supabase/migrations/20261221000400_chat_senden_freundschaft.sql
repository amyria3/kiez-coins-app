-- Chat-Nachrichten senden geht wieder (21.12.2026). 20261221000200_chat_anhaenge hat die Regel „Nachricht an Freund:in“
-- neu angelegt und dabei public.are_friends genommen statt public.are_friends_own. are_friends ist seit
-- 20261209000800_funktionen_wie_tabellen nur intern aufrufbar, also scheiterte jedes Senden mit
-- „42501: permission denied for function are_friends“. Rechte an are_friends bleiben, wie sie sind.
-- Läuft auch mehrfach ohne Fehler.

drop policy if exists "Nachricht an Freund:in" on public.messages;
create policy "Nachricht an Freund:in" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.are_friends_own(sender_id, recipient_id)
    and (challenge_id is null or exists (select 1 from public.challenges c where c.id = challenge_id))
    and (attachment_path is null or split_part(attachment_path, '/', 1) = (select auth.uid())::text)
  );
