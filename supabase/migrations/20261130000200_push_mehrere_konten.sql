-- Push für mehrere Konten auf einem Gerät (Daria, 30.11.2026: „Ich möchte zwei Profile in KiezCoins nutzen und ohne
-- PW Eingabe wechseln“). Die App speichert mehrere Konten je Gerät (src/lib/accountVault.ts). Ein Gerät bekommt
-- Push für jedes Konto, das Push auf diesem Gerät eingeschaltet hat.
--
-- Bisher gehörte ein Gerät (endpoint) genau einer Person: Wer zuletzt Push einschaltete, übernahm es. Jetzt gilt
-- ein Eintrag je Gerät und Konto. Jedes Konto kann nur mit seiner eigenen Anmeldung einen Eintrag anlegen
-- (auth.uid()), also nie für ein fremdes Konto. Beim Abmelden entfernt die App den Eintrag des Kontos
-- (remove_push_subscription, unverändert).
--
-- Die Edge Function `push` nennt das Konto im Titel, wenn auf dem Gerät mehrere Konten Push bekommen, und hängt
-- `?konto=<id>` an den Link; ein Tippen wechselt dann in dieses Konto.
-- Voraussetzung: 20261116000300_push. Läuft auch mehrfach ohne Fehler.

alter table public.push_subscriptions drop constraint if exists push_subscriptions_endpoint_key;
create unique index if not exists push_subscriptions_endpoint_user_idx on public.push_subscriptions (endpoint, user_id);

create or replace function public.save_push_subscription(p_kind text, p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Melde Dich zuerst an.' using errcode = 'P0001'; end if;
  insert into public.push_subscriptions (user_id, kind, endpoint, p256dh, auth)
  values (auth.uid(), p_kind, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint, user_id) do update
    set kind = excluded.kind, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end;
$$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
