-- Chat-Mitteilungen mit oder ohne Vorschau und Bild (Maria Arkadieff, 2026-12-23: „Wir brauchen eine Einstellung:
-- Benachrichtigungen (Chat) mit Vorschau oder ohne und mit Bild oder ohne“).
--
-- * `push_message_preview` (ab Werk an): aus → die Mitteilung nennt nur, wer geschrieben hat („hat Dir geschrieben.“),
--   nicht den Text, das Bild oder den Post. Entschieden beim Einreihen (`push_on_message`), also ohne neuen App-Build.
-- * `push_message_avatar` (ab Werk an): aus → die Edge Function `push` schickt kein Profilbild mit (kein `senderAvatar`,
--   kein `mutableContent`), die Mitteilung kommt mit dem App-Symbol. Gilt, sobald `push` mit #1128 ausgerollt ist.
-- Beide Schalter stehen in der App unter Benachrichtigungen › Wofür? › Nachrichten.
--
-- Läuft mehrfach ohne Fehler.

alter table public.profile_settings add column if not exists push_message_preview boolean not null default true;
alter table public.profile_settings add column if not exists push_message_avatar boolean not null default true;

create or replace function public.push_on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_body text := btrim(new.body);
  v_title text;
  v_preview boolean;
begin
  select coalesce(s.push_message_preview, true) into v_preview
    from public.profile_settings s where s.user_id = new.recipient_id;
  if v_preview is false then
    v_body := 'hat Dir geschrieben.';
  elsif new.challenge_id is not null and v_body = '' then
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
