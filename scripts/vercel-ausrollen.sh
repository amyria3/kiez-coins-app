#!/usr/bin/env bash
# Teil von .github/workflows/vercel-ausrollen.yml: stößt die Vercel-Projekte über Deploy Hooks an, gebündelt und nur bei
# Änderungen. Die Hook-Adressen sind geheim und erscheinen nie im Protokoll.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
REPO="${GITHUB_REPOSITORY:?}"
HEAD_SHA="$(git rev-parse HEAD)"
ABSTAND=$((30 * 60))   # Sekunden zwischen zwei Anstößen je Projekt
GRENZE=90              # Anstöße beider Projekte in 24 Stunden
jetzt=$(date -u +%s)

# Eigene Anstöße beider Projekte in den letzten 24 Stunden
anstoesse() {
  gh api "repos/$REPO/deployments?environment=$1&per_page=100" \
    --jq ".[] | select((.created_at | fromdateiso8601) > ($jetzt - 86400)) | .id" | wc -l
}
summe=$(( $(anstoesse vercel-website) + $(anstoesse vercel-app) ))
echo "Anstöße in 24 Stunden: $summe von $GRENZE"

ausrollen() {
  local name=$1 umgebung=$2 hook=$3 pruefung=$4
  if [ -z "$hook" ]; then echo "$name: kein Deploy Hook hinterlegt, nichts zu tun"; return; fi
  local letzter zeit
  letzter=$(gh api "repos/$REPO/deployments?environment=$umgebung&per_page=1" --jq '.[0] | [.sha, (.created_at | fromdateiso8601)] | @tsv' || true)
  if [ -n "$letzter" ]; then
    read -r vorher zeit <<< "$letzter"
    if [ $((jetzt - zeit)) -lt $ABSTAND ]; then echo "$name: letzter Anstoß vor weniger als 30 Minuten, später"; return; fi
    git cat-file -e "$vorher^{commit}" 2>/dev/null || git fetch -q --depth=300 origin "$vorher" 2>/dev/null || true
    # Die Prüfung endet mit 0, wenn sich seit dem letzten Anstoß nichts geändert hat
    if VERCEL_ENV=production VERCEL_GIT_PREVIOUS_SHA="$vorher" bash "$pruefung"; then echo "$name: unverändert seit ${vorher:0:7}"; return; fi
  fi
  if [ "$summe" -ge $GRENZE ]; then echo "::warning::$name: Grenze von $GRENZE Anstößen in 24 Stunden erreicht, später"; return; fi
  curl -fsS -X POST "$hook" -o /dev/null || { echo "::error::$name: Deploy Hook hat nicht geantwortet"; return 1; }
  printf '{"ref":"%s","environment":"%s","auto_merge":false,"required_contexts":[],"description":"Deploy Hook angestoßen"}' \
    "$HEAD_SHA" "$umgebung" | gh api -X POST "repos/$REPO/deployments" --input - --silent
  summe=$((summe + 1))
  echo "$name: angestoßen für ${HEAD_SHA:0:7}"
}

ausrollen "Website (kiezcoins)" vercel-website "${HOOK_WEBSITE:-}" scripts/website-bauen.sh
ausrollen "Web-App (app-kiezcoins)" vercel-app "${HOOK_APP:-}" scripts/web-app-bauen.sh
