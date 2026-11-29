-- Korrektur zu 20261129000300 (Daria, 2026-11-29: Senden scheiterte mit „42P17: infinite recursion detected in
-- policy for relation "messages"“).
-- Ursache: Die Insert-Regel von messages fragt challenges ab („nur Posts, die man selbst sieht“). Die neue Lese-Regel
-- „Geschickte private Posts lesen“ auf challenges fragte ihrerseits messages ab, mit dessen RLS. So hing messages über
-- challenges wieder an sich selbst, und Postgres bricht beim Senden ab.
-- Lösung: Die Prüfung „wurde mir dieser Post geschickt?“ läuft in einer Funktion mit security definer, ohne RLS von
-- messages. Sie bildet die Lese-Regel von messages selbst nach, damit das Recht genau gleich bleibt: nur Nachrichten an
-- mich, nur von der Ersteller:in, jünger als ein Monat, nur solange wir befreundet sind. Weiterleiten gibt weiter kein
-- Leserecht. Läuft auch mehrfach ohne Fehler.

create or replace function public.post_sent_to_me(p_challenge uuid, p_author uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.messages m
     where m.challenge_id = p_challenge
       and m.recipient_id = (select auth.uid())
       and m.sender_id = p_author
       and m.created_at > now() - interval '1 month'
       and public.are_friends(m.sender_id, m.recipient_id)
  );
$$;
revoke execute on function public.post_sent_to_me(uuid, uuid) from public, anon;
grant execute on function public.post_sent_to_me(uuid, uuid) to authenticated;

drop policy if exists "Geschickte private Posts lesen" on public.challenges;
create policy "Geschickte private Posts lesen" on public.challenges for select to authenticated
  using (
    visibility = 'private'
    and group_id is null
    and not coalesce(very_private, false)
    and status not in ('draft', 'deleted')
    and public.post_sent_to_me(id, author_id)
  );
