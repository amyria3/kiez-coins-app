import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, space, groundStyle } from '../theme/tokens';
import { useDesktop, usePageGutter } from '../theme/layout';
import { FixedBarContext } from './Nudge';

/** Figma „ActionBar“: feste Button-Leiste unten, am Handy Buttons volle Breite, Haupt-Button oben; am Desktop eine Reihe. */
/** `inline`: am Desktop unter dem Inhalt statt als feste Leiste, ohne eigene Fläche und Rand */
export function ActionBar({ children, inline }: { children: ReactNode; inline?: boolean }) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  // Muster für den Daumen nur am Handy: Am Desktop stehen die Knöpfe in einer Reihe an der linken Linie, die
  // Hauptaktion vorn (Designprinzipien 2026-11-29)
  const { desktop } = useDesktop();
  return (
    <FixedBarContext.Provider value>
      <View
        style={inline ? [styles.barDesk, styles.inline] : [styles.bar, { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, space[16]) }, desktop && styles.barDesk]}
      >
        {children}
      </View>
    </FixedBarContext.Provider>
  );
}

const styles = themed(() => StyleSheet.create({
  bar: {
    backgroundColor: color.bg.screen, ...groundStyle,
    paddingTop: space[12],
    gap: space[8],
  },
  barDesk: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
  // Abstand zum Inhalt darüber wie zwischen zwei Abschnitten
  inline: { marginTop: space[24] },
}));
