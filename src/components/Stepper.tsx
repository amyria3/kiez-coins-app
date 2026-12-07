import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { themed, color, radius, space, emphasis } from '../theme/tokens';
import { Icon } from './icons/Icon';

/**
 * Zähler mit Minus und Plus, dazwischen der Wert (2026-11-30: ein Bauteil für Edensteine und Teilnehmende).
 * `children` zeigt den Wert und füllt die Mitte. Minus und Plus sind am Rand ihres Bereichs blass und ohne Wirkung.
 */
export function Stepper({
  value,
  min,
  max,
  onChange,
  lessLabel,
  moreLabel,
  children,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  /** Bereits übersetzte Beschriftung für den Screenreader */
  lessLabel: string;
  moreLabel: string;
  children: ReactNode;
}) {
  const step = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)));
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={lessLabel}
        onPress={() => step(-1)}
        disabled={value <= min}
        style={[styles.stepButton, value <= min && styles.disabled]}
      >
        <Icon name="minus" size={STEP_ICON} color={color.text.primary} />
      </Pressable>
      <View style={styles.value}>{children}</View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={moreLabel}
        onPress={() => step(1)}
        disabled={value >= max}
        style={[styles.stepButton, value >= max && styles.disabled]}
      >
        <Icon name="plus" size={STEP_ICON} color={color.text.primary} />
      </Pressable>
    </View>
  );
}

/** Plus und Minus kleiner als die Hauptsymbole (Daria, 24.10.2026) */
const STEP_ICON = 14;

const styles = themed(() => StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  stepButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.surface,
  },
  disabled: { opacity: emphasis.disabled },
  value: { flex: 1 },
}));
