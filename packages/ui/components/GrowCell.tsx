import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { color, stroke, themed } from '@kiezcoins/ui/theme/tokens';

/** So lange wie das Ein- und Ausfahren der Seitenleiste (`sideRail.ts`), damit beide Bewegungen gleich schwer wirken */
export const GROW_MS = 240;

/**
 * Zelle, die normalerweise auf 0 steht und aufwächst, wenn sie gebraucht wird (Maria Arkadieff, 2026-12-30: „eine
 * Zelle im Layout. Diese Zelle steht normalerweise auf 0 … wächst dann, wenn sie aktiviert wird“, „Übergänge
 * animiert“). Am Handy wächst sie in der Höhe unter dem Inhalt, am Desktop in der Breite als rechte Spalte.
 * Beim Zufahren bleibt der letzte Inhalt stehen, bis die Zelle zu ist. Mit „Bewegung reduzieren“ springt sie.
 * `onFrame` meldet jede Zwischengröße, damit eine Liste darüber mitscrollen kann.
 */
export function GrowCell({
  open,
  size,
  axis,
  onFrame,
  split = false,
  children,
}: {
  open: boolean;
  /** Größe offen, in Punkt */
  size: number;
  axis: 'height' | 'width';
  onFrame?: (px: number) => void;
  /**
   * Steht über der Zelle anderer Inhalt: dieselbe leise Linie wie zwischen den Zellen der rechten Spalte in KiezCoins
   * (`dockSplit` in DesktopFrame, Maria 2026-12-21), nur solange die Zelle da ist
   */
  split?: boolean;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const value = useRef(new Animated.Value(open ? 1 : 0)).current;
  // Zuletzt gezeigter Inhalt: bleibt beim Zufahren sichtbar
  const [kept, setKept] = useState<ReactNode>(open ? children : null);
  useEffect(() => {
    if (open) setKept(children);
  }, [open, children]);
  useEffect(() => {
    if (!onFrame) return;
    const id = value.addListener(({ value: v }) => onFrame(v * size));
    return () => value.removeListener(id);
  }, [value, size, onFrame]);
  useEffect(() => {
    value.stopAnimation();
    if (reduce) {
      value.setValue(open ? 1 : 0);
      if (!open) setKept(null);
      return;
    }
    Animated.timing(value, { toValue: open ? 1 : 0, duration: GROW_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
      if (finished && !open) setKept(null);
    });
  }, [open, reduce, value]);
  const grown = value.interpolate({ inputRange: [0, 1], outputRange: [0, size] });
  return (
    <Animated.View style={[{ overflow: 'hidden' }, split && kept ? styles.split : null, axis === 'height' ? { height: grown } : { width: grown }]} aria-hidden={!open}>
      {/* Innen feste Größe: der Inhalt wird beim Wachsen aufgedeckt, nicht gestaucht */}
      <View style={axis === 'height' ? { height: size } : { width: size, flex: 1 }}>{kept}</View>
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  split: { borderTopWidth: stroke.thin, borderTopColor: color.line.hairline },
}));
