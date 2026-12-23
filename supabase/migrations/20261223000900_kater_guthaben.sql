-- Kater offline ohne Guthaben (Maria Arkadieff, 2026-12-23): Ist das Guthaben des Kontos bei Anthropic aufgebraucht
-- (Ausgabengrenze in der Console), ist der Kater für alle offline. Nachrichten an ihn bleiben in der App als
-- ungelesen stehen und gehen an ihn, sobald er zurück ist. Läuft auch mehrfach ohne Fehler.

-- 1. Eine Zeile für das ganze Konto. Die Edge Function `kater` schreibt sie mit dem Dienstschlüssel: offline beim
--    Fehler „Guthaben leer“, wieder online, sobald eine Antwort durchkommt. Ohne Policies: Niemand sonst schreibt.
create table if not exists public.kater_status (
  id boolean primary key default true check (id),
  offline_seit timestamptz,
  geprueft_am timestamptz not null default now()
);
comment on table public.kater_status is
  'Ob der KI-Kater online ist (Guthaben bei Anthropic). offline_seit null = online. Schreibt nur die Edge Function kater.';
alter table public.kater_status enable row level security;
revoke all on public.kater_status from anon, authenticated;
insert into public.kater_status (id) values (true) on conflict (id) do nothing;

-- 2. Lesen für die App: nur ja oder nein, damit der Kater schon vor der ersten Nachricht offline aussieht
create or replace function public.kater_online()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select offline_seit is null from public.kater_status where id), true);
$$;
comment on function public.kater_online() is 'true, solange der KI-Kater Guthaben hat (public.kater_status).';
revoke all on function public.kater_online() from public, anon;
grant execute on function public.kater_online() to authenticated;
