import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, space } from '../theme/tokens';
import { useDesktop, usePageGutter } from '../theme/layout';
import { FixedBarContext } from './Nudge';

/** Figma „ActionBar“: feste Button-Leiste unten, am Handy Buttons volle Breite, Haupt-Button oben; am Desktop eine Reihe. */
export function ActionBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  // Muster für den Daumen nur am Handy: Am Desktop stehen die Knöpfe in einer Reihe an der linken Linie, die
  // Hauptaktion vorn (Designprinzipien 2026-11-29)
  const { desktop } = useDesktop();
  return (
    <FixedBarContext.Provider value>
      <View style={[styles.bar, { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, space[16]) }, desktop && styles.barDesk]}>{children}</View>
    </FixedBarContext.Provider>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: color.bg.screen,
    paddingTop: space[12],
    gap: space[8],
  },
  barDesk: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
});
