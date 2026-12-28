/**
 * Abstandsrollen (Vorschlag „Designprinzipien“, Documentation › kiez-coins/design/Designprinzipien.md, 2026-11-29).
 * Ein Abstand nimmt die Beziehung, die er ausdrückt, nicht eine Zahl. Die Rolle liefert den Wert zur Breite:
 * Handy unter 680 px, Weit ab 680 px, Breit ab 1200 px (dieselben Schwellen wie die Desktop-Fassung in layout.ts).
 * Abstände an der Schrift (tight, inner) bleiben fest, Abstände zwischen Flächen wachsen mit der Breite.
 * Ohne React Native, damit tests/gap.test.ts die Werte prüfen kann.
 */
export const WIDE_FROM = 680;
export const BROAD_FROM = 1200;

/** 0 Handy, 1 Weit, 2 Breit */
export type WidthClass = 0 | 1 | 2;

const roles = {
  /** Teile einer Angabe: Icon und Wort, Zahl und Einheit */
  tight: [4, 4, 4],
  /** Teile eines Elements: Titel und Nebenzeile, Beschriftung und Feld, Knöpfe nebeneinander */
  inner: [8, 8, 8],
  /** Elemente eines Blocks: Zeilen, Felder, Karten eines Stapels, Überschrift und Inhalt */
  item: [12, 16, 16],
  /** Innenabstand einer Kachel, Karte oder Blase */
  inset: [16, 20, 24],
  /** Zwischen Blöcken */
  block: [40, 48, 48],
  /** Seitenrand und Fuge zwischen Spalten eines Rasters */
  gutter: [16, 24, 48],
} as const;

export type GapRole = keyof typeof roles;
export type Gaps = Record<GapRole, number>;

export function widthClassOf(width: number, desktop: boolean): WidthClass {
  if (!desktop) return 0;
  return width >= BROAD_FROM ? 2 : width >= WIDE_FROM ? 1 : 0;
}

export function gapsFor(c: WidthClass): Gaps {
  return Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, v[c]])) as Gaps;
}
