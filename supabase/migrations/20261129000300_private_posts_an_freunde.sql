-- Private Posts gezielt an Freunde senden (Daria, 2026-11-29: „Ja, gezielt an Freunde“).
-- Ein privater Post (Me & Myself) bleibt für alle anderen unsichtbar. Schickt die Ersteller:in ihn einer Freund:in
-- im Chat, darf genau diese Person genau diesen Post lesen, samt Fotos (can_read_private_photo fragt challenges ab).
-- Das Recht hängt an der Nachricht: Sie verschwindet nach einem Monat oder mit dem Ende der Freundschaft (RLS von
-- messages gilt in der Unterabfrage), dann ist der Post wieder privat. Weiterleiten gibt kein Leserecht, weil nur
-- Nachrichten der Ersteller:in zählen. Sehr privat und Gruppen-Posts bleiben ausgeschlossen.
-- Zusätzliche Policy (permissive, ODER mit „Challenges lesen“); die restriktive Schaufenster-Policy gilt weiter.
-- Voraussetzung: 20261129000100_nachricht_mit_post. Läuft auch mehrfach ohne Fehler.

drop policy if exists "Geschickte private Posts lesen" on public.challenges;
create policy "Geschickte private Posts lesen" on public.challenges for select to authenticated
  using (
    visibility = 'private'
    and group_id is null
    and not coalesce(very_private, false)
    and status not in ('draft', 'deleted')
    and exists (
      select 1 from public.messages m
       where m.challenge_id = challenges.id
         and m.recipient_id = (select auth.uid())
         and m.sender_id = challenges.author_id
    )
  );

-- Schnell finden, wem ein Post geschickt wurde
create index if not exists messages_challenge_idx on public.messages (challenge_id, recipient_id) where challenge_id is not null;
