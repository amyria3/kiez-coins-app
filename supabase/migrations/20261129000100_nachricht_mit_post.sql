-- Posts an Freunde senden (Daria, 2026-11-29): Im Teilen-Dialog stehen die Freund:innen als Reihe. Wer welche
-- antippt, schickt den Post in den Chat. Er erscheint dort als Karte mit Foto und Titel, darunter die freiwillige Notiz.
--
-- 1. messages.challenge_id: der geschickte Post. Ohne Fremdschlüssel, damit Nachrichten bleiben, wenn der Post
--    gelöscht wird; die App zeigt dann „Post nicht mehr da“. Nach einem Monat löscht der Cron-Job die Nachricht ohnehin.
-- 2. body darf leer sein, wenn ein Post dabei ist (Notiz freiwillig).
-- 3. Schicken nur, was die sendende Person selbst sehen darf (Unterabfrage läuft mit ihren Rechten, RLS auf challenges).
--    Ob die Freund:in den Post sehen darf, regelt beim Lesen wieder RLS; die App bietet das Senden nur bei Posts an,
--    die alle sehen (nicht privat, nicht sehr privat, keine Gruppe).
-- 4. Push: „Mira hat Dir einen Post geschickt: „Titel““, mit Notiz die Notiz.
-- Voraussetzung: 20261022000600_messages, 20261116000300_push. Läuft auch mehrfach ohne Fehler.

alter table public.messages add column if not exists challenge_id uuid;

alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages drop constraint if exists messages_body_oder_post;
alter table public.messages add constraint messages_body_oder_post check (
  char_length(body) <= 1000
  and (challenge_id is not null or char_length(btrim(body)) >= 1)
);

drop policy if exists "Nachricht an Freund:in" on public.messages;
create policy "Nachricht an Freund:in" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.are_friends(sender_id, recipient_id)
    and (challenge_id is null or exists (select 1 from public.challenges c where c.id = challenge_id))
  );

create or replace function public.push_on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_body text := btrim(new.body);
  v_title text;
begin
  if new.challenge_id is not null and v_body = '' then
    select public.push_title(c) into v_title from public.challenges c where c.id = new.challenge_id;
    v_body := 'hat Dir einen Post geschickt' || coalesce(': ' || v_title, '') || '.';
  end if;
  perform public.queue_push(new.recipient_id, 'messages', public.push_name(new.sender_id), left(v_body, 120), '/chat/' || new.sender_id);
  return new;
end;
$$;
revoke execute on function public.push_on_message() from public, anon, authenticated;
