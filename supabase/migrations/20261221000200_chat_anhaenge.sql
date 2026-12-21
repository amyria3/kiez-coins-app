-- Bilder und Dateien im Chat (Maria, 21.12.2026: „Ich möchte Bilder / Anhänge per Chat verschicken können, es ist
-- auch ok wenn sie nach 30 Tagen verschwinden“).
--
-- 1. Eine Nachricht trägt höchstens einen Anhang: Pfad im privaten Speicher `chat-anhaenge`, Dateiname, Art, Größe.
--    Text ist freiwillig, wenn ein Anhang dabei ist (wie beim geschickten Post).
-- 2. Speicher `chat-anhaenge`, privat, je Datei höchstens 20 MB. Hochladen nur in den eigenen Ordner
--    (`<user-id>/<datei>`). Lesen darf die Absender:in und wer die Nachricht mit dem Anhang lesen darf. Die Frage nach
--    der Nachricht läuft mit den Rechten der Person, die fragt: Es gilt die RLS von messages, also nur Freund:innen
--    und nur bis einen Monat nach dem Senden.
-- 3. Verschwinden: Der Cron-Job `messages_nach_einem_monat_loeschen` löscht die Nachricht nach einem Monat, danach
--    zeigt keine Zeile mehr auf die Datei. Die Edge Function `fotos-aufraeumen` löscht solche Dateien täglich (sie
--    kennt seit diesem Schritt den Speicher `chat-anhaenge` und die Spalte messages.attachment_path).
-- 4. Push ohne Text: „hat Dir ein Bild geschickt.“ oder „hat Dir eine Datei geschickt.“
--
-- Voraussetzung: 20261022000600_messages, 20261129000100_nachricht_mit_post. Läuft auch mehrfach ohne Fehler.

-- 1. Spalten
alter table public.messages add column if not exists attachment_path text;
alter table public.messages add column if not exists attachment_name text;
alter table public.messages add column if not exists attachment_type text;
alter table public.messages add column if not exists attachment_size integer;

alter table public.messages drop constraint if exists messages_body_oder_post;
alter table public.messages drop constraint if exists messages_body_post_oder_anhang;
alter table public.messages add constraint messages_body_post_oder_anhang check (
  char_length(body) <= 1000
  and (challenge_id is not null or attachment_path is not null or char_length(btrim(body)) >= 1)
  and (attachment_name is null or char_length(attachment_name) <= 200)
);

create index if not exists messages_attachment_path_idx on public.messages (attachment_path) where attachment_path is not null;

-- Senden: Anhang nur aus dem eigenen Ordner
drop policy if exists "Nachricht an Freund:in" on public.messages;
create policy "Nachricht an Freund:in" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.are_friends_own(sender_id, recipient_id)
    and (challenge_id is null or exists (select 1 from public.challenges c where c.id = challenge_id))
    and (attachment_path is null or split_part(attachment_path, '/', 1) = (select auth.uid())::text)
  );

-- 2. Speicher
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-anhaenge', 'chat-anhaenge', false, 20971520, null)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Chat-Anhang hochladen" on storage.objects;
create policy "Chat-Anhang hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-anhaenge' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Chat-Anhang lesen" on storage.objects;
create policy "Chat-Anhang lesen" on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-anhaenge'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.messages m where m.attachment_path = storage.objects.name)
    )
  );

drop policy if exists "Eigenen Chat-Anhang löschen" on storage.objects;
create policy "Eigenen Chat-Anhang löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-anhaenge' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4. Push
create or replace function public.push_on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_body text := btrim(new.body);
  v_title text;
begin
  if new.challenge_id is not null and v_body = '' then
    select public.push_title(c) into v_title from public.challenges c where c.id = new.challenge_id;
    v_body := 'hat Dir einen Post geschickt' || coalesce(': ' || v_title, '') || '.';
  elsif new.attachment_path is not null and v_body = '' then
    v_body := case when new.attachment_type like 'image/%' then 'hat Dir ein Bild geschickt.' else 'hat Dir eine Datei geschickt.' end;
  end if;
  perform public.queue_push(new.recipient_id, 'messages', public.push_name(new.sender_id), left(v_body, 120), '/chat/' || new.sender_id);
  return new;
end;
$$;
revoke execute on function public.push_on_message() from public, anon, authenticated;
