import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { isRtl, t } from '../data/texts';
import { themed, color, fields, shapes, size, space, text } from '../theme/tokens';
import { HandOutline } from './HandOutline';
import { Icon, type IconName } from './icons/Icon';
import { Pill } from './Pill';
import { Text } from './T';

/**
 * Pille mit Rand für Aktionen an einer Auswahl, z. B. „Gruppe verwalten“ mit Zahnrad und „Andere Gruppen zeigen“ mit
 * Pfeil (Daria, 01.12.2026). Seit 01.12.2026 die eine `Pill` in Variante `default`; der Name bleibt für die Importe.
 */
export const BadgeButton = Pill;

/** Klappt die Liste auf und zu: Pfeil runter heißt aufklappen, rauf zuklappen */
export function ListToggle({ open, showLabel, closeLabel, onPress }: { open: boolean; showLabel: string; closeLabel: string; onPress: () => void }) {
  // chevron-right ist in Arabisch und Hebräisch gespiegelt
  const turn = (open ? -90 : 90) * (isRtl() ? -1 : 1);
  const label = open ? closeLabel : showLabel;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <HandOutline line={pillLine()} width={fields.line} />
      <Text style={styles.text} numberOfLines={1}>
        {label}
      </Text>
      <View style={{ transform: [{ rotate: `${turn}deg` }] }}>
        <Icon name="chevron-right" size={14} color={color.text.primary} />
      </View>
    </Pressable>
  );
}

/**
 * Farbe des Rands: immer mit Strich, auch bei Nacht statt als Fläche, wie die Knöpfe im Kalender und „Teilen“ im
 * Schaufenster (Daria, 01.12.2026: „solche Buttons konsistent mit Stroke wie in der Kalenderansicht“)
 */
const pillLine = () => (fields.inkLine || !shapes.outlined ? color.text.primary : color.text.secondary);

const styles = themed(() => StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[6],
    minHeight: size.touchTarget,
    paddingHorizontal: space[16],
    // Rand als gezeichnete Form (HandOutline), nicht als CSS-Rand
    maxWidth: '100%',
  },
  pillSmall: { minHeight: 28, paddingHorizontal: space[12] },
  text: { ...text.body, color: color.text.primary, flexShrink: 1 },
  textSmall: { ...text.bodySm },
  pressed: { opacity: 0.7 },
}));
