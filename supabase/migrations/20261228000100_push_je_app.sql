-- Mitteilungen je App (Maria Arkadieff, 2026-12-28: Kalender als eigene App, „zwei Apps, eine Datenbank“).
-- Fahrplan: Claude Doc „Fahrplan: Kalender als eigene App“, Abschnitt „Gemeinsame Datenbank und Anmeldung“.
--
-- * Spalte `push_subscriptions.app`: welche App das Gerät angemeldet hat, `kiezcoins` oder `kalender`. Standard
--   `kiezcoins`, damit alte KiezCoins-Builds ohne Updates weiter richtig eingetragen werden.
-- * `save_push_subscription` bekommt `p_app` mit Standard `kiezcoins`. Die alte Fassung mit vier Werten fällt weg,
--   sonst wäre ein Aufruf mit vier Werten mehrdeutig. Die Apps rufen per Namen auf (supabase-js `rpc`), alte Builds
--   treffen also die neue Fassung.
-- * Verteilen macht die Edge Function `push`: Kategorie `reminders` (Erinnerungen, Tagesplan, Kater-Schubser) geht
--   an die Geräte der Kalender-App, wenn die Person welche hat, sonst wie bisher an KiezCoins. Alle anderen
--   Kategorien gehen nur an KiezCoins. An `queue_push` und den Auslösern ändert sich nichts.
--
-- Nur erweiternd: Solange keine Kalender-App angemeldet ist, verhält sich alles wie vorher.
-- Danach die Edge Function `push` neu ausrollen (sie läuft auch ohne diese Migration). Läuft mehrfach ohne Fehler.

alter table public.push_subscriptions add column if not exists app text not null default 'kiezcoins';
alter table public.push_subscriptions drop constraint if exists push_subscriptions_app_check;
alter table public.push_subscriptions add constraint push_subscriptions_app_check check (app in ('kiezcoins', 'kalender'));

drop function if exists public.save_push_subscription(text, text, text, text);
create or replace function public.save_push_subscription(
  p_kind text,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_app text default 'kiezcoins'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Melde Dich zuerst an.' using errcode = 'P0001'; end if;
  if coalesce(p_app, 'kiezcoins') not in ('kiezcoins', 'kalender') then
    raise exception 'Unbekannte App.' using errcode = 'P0001';
  end if;
  insert into public.push_subscriptions (user_id, kind, endpoint, p256dh, auth, app)
  values (auth.uid(), p_kind, p_endpoint, p_p256dh, p_auth, coalesce(p_app, 'kiezcoins'))
  on conflict (endpoint, user_id) do update
    set kind = excluded.kind, p256dh = excluded.p256dh, auth = excluded.auth, app = excluded.app, created_at = now();
end;
$$;
revoke execute on function public.save_push_subscription(text, text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text) to authenticated;
