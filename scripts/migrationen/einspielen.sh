#!/usr/bin/env bash
# Spielt Migrationen in eine Datenbank ein, alle in einer Transaktion: Scheitert eine, bleibt alles wie vorher.
# Trägt jede Datei mit Prüfsumme in migrationen.eingespielt ein (im selben Zug, also nie eingespielt ohne Eintrag).
# Aufruf: scripts/migrationen/einspielen.sh <Verbindung> <datei.sql> ...   (Dateinamen aus supabase/migrations)
#   PLAN_NUR=1 scripts/migrationen/einspielen.sh - <datei.sql> ...  gibt nur den Text für den SQL-Editor aus: für
#   Migrationen, die löschen oder umbauen und die Maria nach ihrem Ja selbst einspielt (ohne die psql-Zeilen mit \).
# Fehlermeldungen kommen knapp (VERBOSITY terse): ohne DETAIL-Zeilen, die Zeileninhalte zeigen könnten. Das Repo ist
# öffentlich, also auch die Protokolle der Läufe.
set -euo pipefail
URL=${1:?Verbindung fehlt}; shift
[ $# -gt 0 ] || { echo "Keine Migration angegeben."; exit 1; }
cd "$(dirname "$0")/../.."
PLAN=$(mktemp); trap 'rm -f "$PLAN"' EXIT
DURCH=$(printf '%s' "${DURCH:-von Hand}" | tr -cd 'A-Za-z0-9 :/._#-')
{
  echo '\set ON_ERROR_STOP 1'
  echo '\set VERBOSITY terse'
  echo "set client_min_messages = warning;"
  # Nicht lange auf Sperren warten, sonst steht die App still, bis die Migration durch ist
  echo "set lock_timeout = '5s';"
  echo "set statement_timeout = '120s';"
  echo "begin;"
  for f in "$@"; do
    [[ "$f" =~ ^[0-9]{14}_[a-z0-9_]+\.sql$ ]] || { echo "Ungültiger Name: $f" >&2; exit 1; }
    test -f "supabase/migrations/$f" || { echo "Keine Datei: $f" >&2; exit 1; }
    echo "\\echo '== $f'"
    echo "\\i '$PWD/supabase/migrations/$f'"
  done
  for f in "$@"; do
    sha=$(sha256sum "supabase/migrations/$f" | cut -d' ' -f1)
    echo "insert into migrationen.eingespielt (datei, sha256, durch) values ('$f', '$sha', '$DURCH');"
  done
  echo "commit;"
} > "$PLAN"
if [ "${PLAN_NUR:-}" = 1 ]; then
  # Für den SQL-Editor: psql-Befehle weg, Migration als Text statt \i
  while IFS= read -r z; do
    case "$z" in
      '\i '*) f=${z#\\i \'}; cat "${f%\'}"; echo ;;
      '\'*) ;;
      *) echo "$z" ;;
    esac
  done < "$PLAN"
  exit 0
fi
psql "$URL" -X -q -f "$PLAN" > /dev/null
echo "Eingespielt: $*"
