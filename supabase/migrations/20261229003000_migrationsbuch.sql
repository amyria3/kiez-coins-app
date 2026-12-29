-- Buch der eingespielten Migrationen (Maria Arkadieff, 2026-12-29: Claude darf Migrationen selbst über GitHub
-- einspielen; jede läuft vorher in einer Testdatenbank, und was Daten löscht oder umbaut, braucht vorher ihr Ja).
-- Der Workflow .github/workflows/migrationen.yml trägt hier jede Datei ein, die er einspielt, im selben Zug wie die
-- Migration selbst. Was vorher schon live war, steht in supabase/migrationen-von-hand.txt.
-- Warum nicht die Supabase-eigene Liste supabase_migrations.schema_migrations: Sie kennt nur 32 der 244 Dateien (der
-- Rest kam von Hand über den SQL-Editor), und elf Nummern gibt es doppelt, die erträgt sie nicht.
-- Rein ergänzend: neues Schema, neue Tabelle, keine vorhandenen Daten berührt. Nur für den Workflow, nicht für die App:
-- Das Schema ist nicht über die Schnittstelle erreichbar, Gäste und angemeldete Konten kommen nicht heran.
-- Test: supabase/tests/migrationsbuch.sql.

create schema if not exists migrationen;
revoke all on schema migrationen from public, anon, authenticated;

create table if not exists migrationen.eingespielt (
  datei text primary key check (datei ~ '^[0-9]{14}_[a-z0-9_]+\.sql$'),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  eingespielt_am timestamptz not null default now(),
  durch text not null default 'von Hand'
);
comment on table migrationen.eingespielt is
  'Migrationen, die .github/workflows/migrationen.yml eingespielt hat. Ältere: supabase/migrationen-von-hand.txt im Repo.';

alter table migrationen.eingespielt enable row level security;
revoke all on migrationen.eingespielt from public, anon, authenticated;
