import { Children, Fragment, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, space, size, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { FixedBarContext } from './Nudge';
import { ROW_MIN_WIDTH } from './Button';

/** Figma „ActionBar“: feste Button-Leiste unten, am Handy Buttons volle Breite, Haupt-Button oben; am Desktop eine Reihe, ein einzelner Knopf in Spaltenbreite. */
/** `inline`: am Desktop unter dem Inhalt statt als feste Leiste, ohne eigene Fläche und Rand */
/** `stacked`: am Desktop untereinander wie am Handy, z. B. „Mit Passcode beitreten“ unter „Neue Gruppe gründen“ (Daria, 2026-12-02) */
export function ActionBar({ children, inline, stacked }: { children: ReactNode; inline?: boolean; stacked?: boolean }) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  // Muster für den Daumen nur am Handy: Am Desktop stehen die Knöpfe in einer Reihe an der linken Linie, die
  // Hauptaktion vorn (Designprinzipien 2026-11-29)
  const { desktop } = useDesktop();
  // Breitenregel am Desktop (Daria, 01.12.2026, „unklar wieso unterschiedliche Breite“): Knöpfe übereinander sind
  // gleich breit (320, siehe Button `desk`), nur mehrere nebeneinander richten sich nach ihrer Beschriftung. Ein
  // einzelner Knopf steht in der Spalte der Knöpfe darüber und bekommt deren Breite. Ghost bleibt Textlink.
  const items = buttons(children);
  // Die Leiste misst ihre Zeile (Raumregel): Passen die Knöpfe mit Form nicht in ihrer Mindestbreite nebeneinander,
  // stehen sie untereinander in Spaltenbreite wie am Handy. Sonst brach die Reihe um, und die Knöpfe blieben 200 breit
  // an der linken Linie stehen (Vorlage „Ablauf“, Spalte 320, Maria Arkadieff, 2026-12-28). Ghost zählt nicht, er
  // steht als Textlink hinter dem Haupt-Button und bricht notfalls um.
  // Bricht eine Reihe trotzdem um (Haupt-Button mit Ghost dahinter), stehen auch sie untereinander. Gemerkt je Breite:
  // Ändert sich die Breite, versucht die Leiste wieder die Reihe.
  const [row, setRow] = useState({ width: 0, wrapped: false });
  const formed = items.filter((i) => (i.props as { variant?: string }).variant !== 'ghost').length;
  const crowded = row.wrapped || (formed > 1 && row.width > 0 && row.width < formed * ROW_MIN_WIDTH + (formed - 1) * space[12]);
  const single = items.length === 1 && (items[0].props as { variant?: string }).variant !== 'ghost';
  const lone = stacked || crowded || single;
  const onLayout = (e: LayoutChangeEvent) => {
    const width = Math.round(e.nativeEvent.layout.width);
    const wrapsNow = !lone && e.nativeEvent.layout.height > size.control * 1.5;
    setRow((r) => (r.width !== width ? { width, wrapped: wrapsNow } : wrapsNow && !r.wrapped ? { width, wrapped: true } : r));
  };
  return (
    <FixedBarContext.Provider value>
      <View
        onLayout={onLayout}
        style={inline ? [styles.barDesk, lone && styles.column, styles.inline] : [styles.bar, { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, space[16]) }, desktop && styles.barDesk, desktop && lone && styles.column]}
      >
        {children}
      </View>
    </FixedBarContext.Provider>
  );
}

/** Die Knöpfe der Leiste, auch wenn die Seite sie in ein Fragment legt */
function buttons(nodes: ReactNode): ReactElement[] {
  return Children.toArray(nodes).flatMap((n) =>
    !isValidElement(n) ? [] : n.type === Fragment ? buttons((n.props as { children?: ReactNode }).children) : [n],
  );
}

const styles = themed(() => StyleSheet.create({
  bar: {
    backgroundColor: color.bg.screen, ...groundStyle,
    paddingTop: space[12],
    gap: space[8],
  },
  barDesk: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
  // Ohne Umbruch: Mit `flexWrap` dehnt `stretch` den Knopf nur auf die Breite seiner Zeile
  column: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  // Abstand zum Inhalt darüber wie zwischen zwei Abschnitten
  inline: { marginTop: space[24] },
}));
