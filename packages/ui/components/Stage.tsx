import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { themed } from '@kiezcoins/ui/theme/tokens';
import { COLUMN_WIDTH } from './Button';

/**
 * Säule einer Bühne (Willkommen, Kater-Seite). Bühnen haben keine linke Linie, alles steht mittig auf einer Achse
 * (Designprinzipien 2026-11-29). Flex-Regel (Daria, 2026-12-03): Die Säule gibt Breite und Ausrichtung vor, die Teile
 * darin setzen keine eigene Breite und keinen eigenen Rand. Den Seitenrand gibt die Seite (`usePageGutter()`).
 *
 * Breite: am Handy die ganze Breite zwischen den Seitenrändern, am Desktop so breit wie ein Knopf dort höchstens wird
 * (`COLUMN_WIDTH`, wie `KaterMessage`). So stehen Blase, Text und Knöpfe auf denselben zwei Kanten.
 */
export function StageColumn({ children, gap, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  const { desktop } = useDesktop();
  return <View style={[styles.column, desktop && styles.desk, gap != null && { gap }, style]}>{children}</View>;
}

const styles = themed(() => StyleSheet.create({
  column: { width: '100%', alignSelf: 'center', alignItems: 'stretch' },
  desk: { maxWidth: COLUMN_WIDTH },
}));
