#!/usr/bin/env bash
# Baut eine Testdatenbank als Abbild der Live-Datenbank: frische lokale Supabase (Docker), darin Rollen und Schema von
# live, wie die tägliche Sicherung im Doku-Repo (scripts/sicherung/, seit 2026-12-23 jede Nacht geprüft).
# Ohne Zeilen von live (Koordinator, 2026-12-29, Maria: private Daten schützen): Das Repo ist öffentlich, und für rein
# ergänzende Migrationen genügt das Schema. Die Tests legen ihre eigenen Probezeilen an. Scheitert eine Migration live
# doch an vorhandenen Zeilen, rollt die Transaktion zurück, und nichts ist passiert.
# Aufruf: scripts/migrationen/testdatenbank.sh <Live-Verbindung>
# Danach läuft die Testdatenbank unter postgresql://postgres:postgres@127.0.0.1:54322/postgres.
# Die Zeitpläne aus pg_cron werden angelegt, aber gleich abgeschaltet: Die Testdatenbank soll nichts verschicken.
# Abschalten über cron.alter_job: postgres darf cron.job lokal nicht direkt ändern (Probelauf 2026-12-29).
# Ins Protokoll kommen nur Zahlen.
set -euo pipefail
URL=${1:?Verbindung fehlt}
HIER=$(cd "$(dirname "$0")" && pwd)
AB=$(mktemp -d); PROJ=$(mktemp -d)
supabase db dump --db-url "$URL" -f "$AB/roles.sql" --role-only >/dev/null
supabase db dump --db-url "$URL" -f "$AB/schema.sql" >/dev/null
psql "$URL" -X -At -v ON_ERROR_STOP=1 -f "$HIER/zusatz.sql" > "$AB/zusatz.sql"
psql "$URL" -X -At -v ON_ERROR_STOP=1 -f "$HIER/cron.sql" > "$AB/cron.sql"
( cd "$PROJ" && supabase init --force >/dev/null )
( cd "$PROJ" && supabase start -x studio,imgproxy,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta,mailpit,kong,postgrest >/dev/null )
ZIEL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
# Rollen-Einstellungen, die nur Supabase setzen darf, lässt das Zurückspielen aus (wie im Doku-Repo)
grep -vE '^ALTER ROLE "supabase_|SET "?session_preload_libraries"?' "$AB/roles.sql" > "$AB/roles_ziel.sql" || true
psql "$ZIEL" -X -q --single-transaction -v ON_ERROR_STOP=1 -v VERBOSITY=terse \
  -f "$AB/roles_ziel.sql" -f "$AB/schema.sql" -f "$AB/zusatz.sql" >/dev/null
psql "$ZIEL" -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=terse -f "$AB/cron.sql" \
  -c 'select cron.alter_job(jobid, active => false) from cron.job' >/dev/null
rm -rf "$AB"
echo "Testdatenbank steht: $(psql "$ZIEL" -X -At -c "select count(*) from pg_tables where schemaname = 'public'") Tabellen, $(psql "$ZIEL" -X -At -c 'select count(*) from auth.users') Konten (ohne Zeilen von live)."
