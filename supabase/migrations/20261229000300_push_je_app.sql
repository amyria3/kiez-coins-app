-- Mitteilungen je App (28.12.2026, Umzug in den Kalender): Hat jemand KiezCoins und KiezCoins Kalender auf dem Handy,
-- kommt sonst jede Erinnerung zweimal. Die Edge Function `push` verteilt nach `app` (supabase/functions/push/geraete.ts):
-- Erinnerungen, Tagesplan und Termine an den Kalender, sobald er angemeldet ist, alles andere an KiezCoins.
--
-- * Spalte `push_subscriptions.app`, Standard `kiezcoins`: Alle bisherigen Geräte und alle älteren App-Versionen
--   (die `save_push_subscription` mit vier Werten aufrufen) bleiben KiezCoins. Web-Push teilen sich beide Apps je
--   Browser (gleicher Ursprung), dort spielt `app` keine Rolle.
-- * `save_push_subscription` mit fünftem Wert `p_app`: Die Kalender-App meldet sich damit an. Die Fassung mit vier
--   Werten bleibt unverändert bestehen.
-- Nur Erweiterung. Die ausgerollte Function liest `app` nicht und schickt wie bisher an alle Geräte; die neue Fassung
-- der Function läuft auch ohne diese Migration (dann zählt jedes Gerät als KiezCoins). Läuft mehrfach ohne Fehler.

alter table public.push_subscriptions add column if not exists app text not null default 'kiezcoins';
alter table public.push_subscriptions drop constraint if exists push_subscriptions_app_check;
alter table public.push_subscriptions add constraint push_subscriptions_app_check check (app in ('kiezcoins', 'kalender'));

create or replace function public.save_push_subscription(p_kind text, p_endpoint text, p_p256dh text, p_auth text, p_app text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Melde Dich zuerst an.' using errcode = 'P0001'; end if;
  if p_app is null or p_app not in ('kiezcoins', 'kalender') then raise exception 'Unbekannte App.' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('web', 'expo') then raise exception 'Unbekannte Art.' using errcode = 'P0001'; end if;
  -- Wie die Fassung mit vier Werten (Migration 20261130000200): mehrere Konten je Gerät, je Konto eine Zeile. Web-Push
  -- teilen sich beide Apps je Browser; dort bleibt es KiezCoins, so bekommt der Browser alles genau einmal.
  insert into public.push_subscriptions (user_id, kind, endpoint, p256dh, auth, app)
  values (auth.uid(), p_kind, p_endpoint, p_p256dh, p_auth, case when p_kind = 'web' then 'kiezcoins' else p_app end)
  on conflict (endpoint, user_id) do update
    set kind = excluded.kind, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now(),
        app = case when excluded.kind = 'web' then 'kiezcoins' else excluded.app end;
end;
$$;
revoke execute on function public.save_push_subscription(text, text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text) to authenticated;
