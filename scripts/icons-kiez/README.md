# Werkzeuge für Kiez-Icons

Wie ein neues Icon entsteht, steht in der Doku `kiez-coins/design/Icons_zeichnen.md` (Abschnitt „So entsteht ein neues Icon“) und im `Icon_Regelwerk.md` (Raster: Zeichenfläche 35 hoch, Tinte 34, Federbreite 2,8). Vor dem ersten Strich lesen. Die Werkzeuge lesen die Icon-Quellen in `packages/ui/components/icons/` und liegen seit 2026-12-23 hier statt im Claude-Projektordner, damit jede Sitzung sie hat.

- `icon-mass.py <repo> [--klartext] [icon …]`: misst je Icon Tintenhöhe, Federbreite, Spiegelasymmetrie und Kantenunruhe gegen Marias Icons. Mit `--klartext` die Linie aus `klartextSvgs.ts` (dort zählen Höhe und Asymmetrie der umschlossenen Form). Findet auch Namen mit Bindestrich (`clock-filled`) und Breiten mit Komma. Braucht `pip install numpy pillow scikit-image scipy` und Node mit Playwright (Chromium).
- `hand-nachziehen.py <repo> [--write] [--params seed,neigung,biegung,kippen,ausrutscher] [icon …]`: gibt einem Icon in Kiez und Klartext dieselbe schiefe Grundform und wenige Ausrutscher, Tintenhöhe bleibt. Ohne `--write` nur Probelauf.
- `hand.py` und `kiez_hand.mjs`: `hand()` für die Handanmutung an Kanten (Python und JavaScript), zuletzt und nur auf Körper.
- `idealbeispiel-lupe.py <repo> <aus.json>`: **das Idealbeispiel für ein Outline-Icon** (Lupe aus dem dritten Doku-Test, 2026-12-23, Maria Arkadieff: „klasse“), seit #1182 das Icon `search`. Mit den Standardwerten entstehen zeichengleich die Pfade in `svgs.ts` und `klartextSvgs.ts`. Glas = Marias Kamera-Ring (außen 0,96, innen 0,99 skaliert), Outline-Ring = dieselbe Außenkante auf die Bandmitte verkleinert, Hals, Griff und Glanz Punkt für Punkt gesetzt, 45° gedreht, auf Tinte 34 skaliert (k 1,015). Kein `hand()`. Schritt für Schritt erklärt in der Doku, `Icons_zeichnen.md`, „Idealbeispiel: die Lupe“.
- `beispiel-lupe.py <repo> <aus.json>`: Vorbild für ein gezeichnetes Icon (Lupe aus dem zweiten Doku-Test, 2026-12-23): Glas aus Marias Kamera-Ring, Hals, Griff und Glanz von Hand gesetzt, Klartext aus derselben Form. Nicht in der App.
- `blatt-drei-looks.mjs <repo> <blatt.png> [name:phosphor-name:Beschriftung …]`: Blatt mit dem neuen Icon neben Kamera, Haus und Herz in Kiez, Klartext und Mono, hell und dunkel, groß und in Zeilengröße. Vor dem Zeigen selbst ansehen. Die Seite wird so breit, wie die Icons brauchen. Fehlt ein Name in `phosphorSvgs.ts`, nennt das Skript den Weg: Namen in `scripts/phosphor-icons.mjs` eintragen und `node scripts/phosphor-icons.mjs` ausführen.

## Verworfen: Leisten-Icons nach einer Vorlage (2026-11-29)

Sechs Motive (Kalender, Doppelherz, Umschlag, Krone, Menü, Kamera) in der Sprache einer Vorlage, gefüllte Grundformen mit einem Stern. Sie standen vom 29.11.2026 (PR #588) bis zur Rücknahme am selben Tag in der App. Daria hat sie verworfen.

Die App nutzt sie nicht. Die Dateien bleiben hier, damit nichts verloren geht:

- `kiez.mjs`, `fit.mjs`, `fit.json`: Formen, Messung und Einpassung
- `gen.mjs`: schreibt `kiezSvgs.ts` in diesen Ordner (`node scripts/icons-kiez/gen.mjs`)
- `kiezSvgs.ts`: der erzeugte Satz, wie er in der App stand
