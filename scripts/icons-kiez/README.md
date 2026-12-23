# Werkzeuge für Kiez-Icons

Wie ein neues Icon entsteht, steht in der Doku `kiez-coins/design/Icons_zeichnen.md` (Abschnitt „So entsteht ein neues Icon“) und im `Icon_Regelwerk.md` (Raster: Zeichenfläche 35 hoch, Tinte 34, Federbreite 2,8). Vor dem ersten Strich lesen. Die drei Werkzeuge lesen die Icon-Quellen in `src/components/icons/` und liegen seit 2026-12-23 hier statt im Claude-Projektordner, damit jede Sitzung sie hat.

- `icon-mass.py <repo> [icon …]`: misst je Kiez-Icon Tintenhöhe, Federbreite, Spiegelasymmetrie und Kantenunruhe gegen Marias Icons. Braucht Python mit numpy, pillow, scikit-image, scipy und Node mit Playwright (Chromium).
- `hand-nachziehen.py <repo> [--write] [--params seed,neigung,biegung,kippen,ausrutscher] [icon …]`: gibt einem Icon in Kiez und Klartext dieselbe schiefe Grundform und wenige Ausrutscher, Tintenhöhe bleibt. Ohne `--write` nur Probelauf.
- `hand.py` und `kiez_hand.mjs`: `hand()` für die Handanmutung an Kanten (Python und JavaScript), zuletzt und nur auf Körper.
- `beispiel-lupe.py <repo> <aus.json>`: Vorbild für ein gezeichnetes Icon (Lupe aus dem zweiten Doku-Test, 2026-12-23): Glas aus Marias Kamera-Ring, Hals, Griff und Glanz von Hand gesetzt, Klartext aus derselben Form. Nicht in der App.
- `blatt-drei-looks.mjs <repo> <blatt.png> [name:phosphor-name:Beschriftung …]`: Blatt mit dem neuen Icon neben Kamera, Haus und Herz in Kiez, Klartext und Mono, hell und dunkel, groß und in Zeilengröße. Vor dem Zeigen selbst ansehen.

## Verworfen: Leisten-Icons nach einer Vorlage (2026-11-29)

Sechs Motive (Kalender, Doppelherz, Umschlag, Krone, Menü, Kamera) in der Sprache einer Vorlage, gefüllte Grundformen mit einem Stern. Sie standen vom 29.11.2026 (PR #588) bis zur Rücknahme am selben Tag in der App. Daria hat sie verworfen.

Die App nutzt sie nicht. Die Dateien bleiben hier, damit nichts verloren geht:

- `kiez.mjs`, `fit.mjs`, `fit.json`: Formen, Messung und Einpassung
- `gen.mjs`: schreibt `kiezSvgs.ts` in diesen Ordner (`node scripts/icons-kiez/gen.mjs`)
- `kiezSvgs.ts`: der erzeugte Satz, wie er in der App stand
