#!/usr/bin/env bash
# Videos für die Abzeichen-Karten (Daria, 2026-12-02): je Abzeichen das Meer ohne Objekt als rechteckiger Ausschnitt,
# nahtlose Schleife von 25,6 s, 864 × 552, 25 fps. Ab 25,6 s, damit alle Wellen eingeschwungen sind.
# Aufruf aus dem Repo: bash scripts/animationen/karten.sh   Ergebnis: assets/abzeichen/<kind>-karte.mp4
set -e
H="$(cd "$(dirname "$0")" && pwd)"; R="$H/../.."; T="${TMPDIR:-/tmp}/karten"
r(){ k="$1"; o="$T/$k"; rm -rf "$o"
  node "$H/kframes.mjs" "$R/public/animations/$k-meer.svg" "$o" 25.6 640 864
  ffmpeg -y -loglevel error -framerate 25 -i "$o/%04d.png" -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -movflags +faststart "$R/assets/abzeichen/$k-karte.mp4"
  rm -rf "$o"; echo fertig $k; }
r pionier & r lotse & r anfuehrer & r seebaer & r macher &
wait
