import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { CALENDAR_STACK_WIDTH, calendarAside } from '@kiezcoins/ui/components/CalendarFrame';

import { Text } from '@kiezcoins/ui/components/T';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Breite der Stapel-Spalte neben 3 Tagen und Woche: so breit wie die Seitenleiste links (Außenleisten gleich breit,
 * Daria 2026-11-29), schmaler als ein geöffneter Eintrag, das Raster braucht den Platz
 */
export const STACK_ASIDE_WIDTH = CALENDAR_STACK_WIDTH;

/**
 * Stapel rechts neben 3 Tagen und Woche (Desktop, Fahrplan „Einplanen per Ziehen“): dieselbe Stapel-Liste wie in der
 * Ansicht Stapel, Aufgaben lassen sich von hier in eine Uhrzeit ziehen. „Ausblenden“ gibt dem Raster die volle Breite;
 * öffnet sich ein Eintrag, wächst darunter die Zelle fürs Bearbeiten und schiebt den Stapel nach oben aus dem Bild.
 */
export function StackAside({ onHide, barHeight, children }: { onHide: () => void; barHeight?: number; children: ReactNode }) {
  return (
    <View style={styles.column}>
      <ScrollView contentContainerStyle={calendarAside.content}>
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
    // Die Linie zur Mitte zieht die Spalte darum (`AsideColumn` im Tag), hier keine zweite
    column: { flex: 1, width: '100%', minWidth: STACK_ASIDE_WIDTH },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { ...text.headline, color: color.text.primary },
    hide: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingVertical: space[12] },
    hint: { ...text.small, color: color.text.secondary },
  }),
);
