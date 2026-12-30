-- Notfall in KiezCoins Digital Detox (Maria Arkadieff, 2026-12-29; Bau freigegeben 2026-12-30 „Alles“).
-- Eine laufende Sperre lässt sich nur im absoluten Notfall lösen, mit zwei Faktoren: Eine Vertrauensperson, die Detox
-- selbst hat, gibt auf ihrem iPhone frei. Ohne Vertrauensperson geht ein Einmalcode an die eigene Mail (schwächer, die
-- App sagt das). Detox hat kein Konto: Ein Gerät meldet sich mit einer zufälligen Kennung und einem Geheimnis an.
-- Gespeichert wird nur, was der Notfall braucht: Prüfsumme des Geheimnisses, Push-Adresse, wer wessen Vertrauensperson
-- ist (samt selbst gewähltem Namen), offene Bitten. Keine Mail-Adresse (die schickt das Gerät mit der Bitte mit), nichts über Apps oder Nutzung.
-- Rein ergänzend: neue Tabellen, keine vorhandenen Daten berührt. Nur die Edge Function `detox` greift mit dem
-- Dienstschlüssel zu; Gäste und angemeldete Konten kommen nicht heran. Test: supabase/tests/detox_notfall.sql.

create table if not exists public.detox_devices (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  push_token text check (push_token is null or length(push_token) <= 200),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
comment on table public.detox_devices is 'Geräte von KiezCoins Digital Detox, ohne Konto. Nur für die Edge Function detox.';

-- Wer wessen Vertrauensperson ist: höchstens eine je Gerät, nie das Gerät selbst
create table if not exists public.detox_trust (
  device uuid primary key references public.detox_devices(id) on delete cascade,
  trusted uuid not null references public.detox_devices(id) on delete cascade,
  -- Wie die Vertrauensperson die bittende Person sieht, selbst gewählt (zum Beispiel ein Vorname)
  name text not null default '' check (length(name) <= 40),
  created_at timestamptz not null default now(),
  check (device <> trusted)
);
create index if not exists detox_trust_trusted on public.detox_trust (trusted);

-- Einladung per Link oder QR-Code, 30 Minuten gültig, einmal benutzbar
create table if not exists public.detox_invites (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  device uuid not null references public.detox_devices(id) on delete cascade,
  name text not null default '' check (length(name) <= 40),
  expires_at timestamptz not null default now() + interval '30 minutes'
);

-- Bitte um Freigabe einer laufenden Sperrzeit. `code_hash` nur beim Weg über die eigene Mail.
create table if not exists public.detox_releases (
  id uuid primary key default gen_random_uuid(),
  device uuid not null references public.detox_devices(id) on delete cascade,
  plan_name text not null check (length(plan_name) between 1 and 80),
  via text not null check (via in ('vertrauen', 'mail')),
  status text not null default 'offen' check (status in ('offen', 'frei', 'abgelehnt')),
  code_hash text check (code_hash is null or code_hash ~ '^[0-9a-f]{64}$'),
  tries smallint not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes'
);
create index if not exists detox_releases_device on public.detox_releases (device, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['detox_devices', 'detox_trust', 'detox_invites', 'detox_releases'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end;
$$;

-- Notaus: Häkchen sperrt den Notfall (Function antwortet 503), Sperren auf dem Gerät laufen weiter
do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('detox', 'Notfall in Digital Detox', 'Edge Function detox: Vertrauensperson koppeln, Freigabe erbitten, Code per Mail. Die Sperren auf dem iPhone laufen ohne sie weiter.', '{}')
  on conflict (key) do nothing;
end;
$$;
