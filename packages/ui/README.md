# @kiezcoins/ui

Gemeinsame Gestaltung aller KiezCoins-Apps (KiezCoins, Kalender, später weitere). Entschieden von Maria am 28.12.2026:
Style und Bauteile gemeinsam, ein Repo mit Workspaces, nichts wird bei npm veröffentlicht.

- `theme/`: Tokens, Looks, Raster, Abstände, Schriftmaße. Import: `import { color } from '@kiezcoins/ui/theme/tokens'`.
- Bauteile, Icons und Layout-Vorlagen ziehen schrittweise nach (Plan: Fahrplan „Kalender als eigene App“).

Regeln (ESLint prüft sie): Ein Paket importiert nie aus einer App (`src/…`), und `ui` kennt die Datenbank nicht.
Texte und Daten bekommt ein Bauteil von außen übergeben.

**Umziehen, nicht nachbauen (Maria, 28.12.2026):** Gibt es ein Bauteil schon, etwa den Umschalter `Segments` samt Animation,
wandert genau dieses Bauteil ins Paket und wird dort genutzt. Kein Bauteil wird für eine neue App neu gebaut.
