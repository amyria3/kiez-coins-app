import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';

import { Text } from '@kiezcoins/ui/components/T';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { ASIDE_PAD, GRID } from '@kiezcoins/ui/components/desktopColumns';
import { DESKTOP_SIDE_WIDTH } from '@kiezcoins/ui/theme/layout';

/**
 * Breite der Stapel-Spalte neben 3 Tagen und Woche: so breit wie die Seitenleiste links (Außenleisten gleich breit,
 * Daria 2026-11-29), schmaler als ein geöffneter Eintrag, das Raster braucht den Platz
 */
export const STACK_ASIDE_WIDTH = DESKTOP_SIDE_WIDTH;

/**
 * Stapel rechts neben 3 Tagen und Woche (Desktop, Fahrplan „Einplanen per Ziehen“): dieselbe Stapel-Liste wie in der
 * Ansicht Stapel, Aufgaben lassen sich von hier in eine Uhrzeit ziehen. „Ausblenden“ gibt dem Raster die volle Breite;
 * ist rechts ein Eintrag offen, steht der statt der Stapel da.
 */
export function StackAside({ onHide, barHeight, children }: { onHide: () => void; barHeight?: number; children: ReactNode }) {
  return (
    <View style={styles.aside}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Erste Zeile auf der Mittellinie der Kopfleiste links daneben (Raster, Maria 2026-12-29) */}
        <View style={[styles.head, barHeight ? { height: barHeight } : null]}>
          <Text style={styles.title} accessibilityRole="header">
            Stapel
          </Text>
          <Text style={styles.hide} accessibilityRole="button" onPress={onHide}>
            Ausblenden
          </Text>
        </View>
        <Text style={styles.hint}>Zieh eine Aufgabe in den Kalender, um sie einzuplanen.</Text>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    aside: { width: STACK_ASIDE_WIDTH, borderLeftWidth: 1, borderLeftColor: color.line.hairline },
    // Rechte Spalte wie in KiezCoins (`desktopColumns.ts`): 24 + 16 Luft an der Linie, 48 zum Fenster, Zeile 1 bei 28
    content: { paddingLeft: ASIDE_PAD, paddingRight: GRID, paddingTop: space[24] + space[4], paddingBottom: space[48], gap: space[16] },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { ...text.headline, color: color.text.primary },
    hide: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingVertical: space[12] },
    hint: { ...text.small, color: color.text.secondary },
  }),
);
