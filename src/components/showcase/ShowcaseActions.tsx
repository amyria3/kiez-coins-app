import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { themed, space } from '@kiezcoins/ui/theme/tokens';

/**
 * Reihe unter dem Namen eines Schaufensters: Folgen, Teilen, Digitale Visitenkarte in einer Reihe (Daria, 01.12.2026:
 * „Still random Position“).
 *
 * Kein Wechsel und kein Weg zur Liste mehr hier (Daria, 02.12.2026: „ich bin ja schon in meinem Schaufenster“): Zur
 * Liste „Deine Schaufenster“ führt der Pfeil zurück oben. Den alten Wechsel mit Dropdown wollte Daria aufheben:
 * `git show 5638594`. Nicht „Switch“: So heißt bei Daria nur die Umschaltleiste oben im Feed (2026-12-08).
 */
export function ShowcaseActions({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <View style={styles.row}>{children}</View>;
}

const styles = themed(() => StyleSheet.create({
  // Wie die Pillen unter dem Gruppennamen (GroupBar): Abstand 8, bricht bei Bedarf um
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8] },
}));
