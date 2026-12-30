import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ASIDE_PAD, COLUMN_AIR, GRID, PAGE_GUTTER_DESK } from '@kiezcoins/ui/components/desktopColumns';
import { DESKTOP_MENU_WIDTH, DESKTOP_SIDE_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Layout-Vorlage „Kalender-Raster“ (Maria, 2026-12-29: „entweder wir nutzen bestehende Layout-Vorlagen oder wir
 * erstellen eine neue Layout-Vorlage“). Am Desktop drei Spalten nebeneinander, das Ganze so breit wie das Fenster:
 * - links die einfahrbare Seitenleiste (`DesktopSide`);
 * - die Mitte links bündig, Inhalt höchstens `CALENDAR_MAIN_MAX` breit (Wochenraster), Luft zu den Linien wie im
 *   Desktop-Raster (`COLUMN_AIR` + Seitenrand);
 * - rechts, nur wenn etwas offen ist, eine Spalte (`CalendarAside`): geöffneter Eintrag oder Stapel.
 * Anders als `DesktopFrame` (mittige Lesespalte) braucht das Kalenderraster die Breite des Fensters.
 * Am Handy nur die Mitte.
 */

/** Zeile 1: 28 bis zur Kopfleiste, darunter 48 bis Zeile 2 (Titel, Hauptaktion) */
export const CALENDAR_ROW_ONE = space[24] + space[4];
/** Luft der Mitte bis zu den Linien und zum Fensterrand: 24 Luft + 24 Seitenrand */
export const CALENDAR_MAIN_PAD = COLUMN_AIR + PAGE_GUTTER_DESK;
/** Höchstbreite des Inhalts der Mitte (Raster mit 3 Tagen oder Woche) */
export const CALENDAR_MAIN_MAX = 1100;
/** Rechte Spalte für Stapel: so breit wie die Seitenleiste links (Außenleisten gleich breit, Daria 2026-11-29) */
export const CALENDAR_STACK_WIDTH = DESKTOP_SIDE_WIDTH;
/** Rechte Spalte für einen geöffneten Eintrag: Feld wie die Lesebreite Menü ohne 2 × 24, die Ränder nach dem Raster dazu */
export const CALENDAR_ENTRY_WIDTH = DESKTOP_MENU_WIDTH - 2 * space[24] + ASIDE_PAD + GRID;

export function CalendarFrame({
  desktop,
  side,
  aside,
  overlay,
  children,
}: {
  desktop: boolean;
  side?: ReactNode;
  aside?: ReactNode;
  /** Liegt über allem, gemessen am ganzen Fenster (z. B. eine gezogene Aufgabe) */
  overlay?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={[styles.page, desktop && styles.row]}>
      {desktop ? side : null}
      <View style={styles.main}>{children}</View>
      {desktop ? aside : null}
      {overlay}
    </View>
  );
}

/** Rechte Spalte: Trennlinie 1 Punkt, Inhalt mit `calendarAside.content` */
export function CalendarAside({ width, children }: { width: number; children: ReactNode }) {
  return <View style={[calendarAside.column, { width }]}>{children}</View>;
}

export const calendarAside = themed(() =>
  StyleSheet.create({
    column: { borderLeftWidth: 1, borderLeftColor: color.line.hairline },
    // Rechte Spalte wie in KiezCoins (`desktopColumns.ts`): 24 + 16 Luft an der Linie, 48 zum Fenster, Zeile 1 bei 28
    content: { paddingLeft: ASIDE_PAD, paddingRight: GRID, paddingTop: CALENDAR_ROW_ONE, paddingBottom: space[48], gap: space[16] },
  }),
);

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1 },
    row: { flexDirection: 'row' },
    main: { flex: 1, minWidth: 0 },
  }),
);
