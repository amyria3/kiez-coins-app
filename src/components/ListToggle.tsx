import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { isRtl, t } from '../data/texts';
import { themed, color, fields, shapes, size, space, text } from '../theme/tokens';
import { HandOutline } from './HandOutline';
import { Icon, type IconName } from './icons/Icon';
import { Text } from './T';

/**
 * Pille mit Rand für Aktionen an einer Auswahl, z. B. „Gruppe verwalten“ mit Zahnrad und „Andere Gruppen zeigen“ mit
 * Pfeil (Daria, 01.12.2026: „Mit einem pressbaren Badge mit rundem Rand, Stroke und Pfeil rauf und runter, der rechts
 * ist und sagt ‚Andere Gruppen zeigen‘ oder ‚Liste der Gruppen schließen‘, wüsste ich, was ich gerade mache“; „Auch
 * Zahnrad kann in so einen Badge neben dem Label ‚Gruppe verwalten‘“). Vorher hingen ein nackter Pfeil und ein
 * Zahnrad am Namen, und es war nicht klar, worauf sie sich beziehen. Jetzt sagt jede Pille, was sie tut.
 *
 * Form wie `Chip` (Form.tsx), z. B. „Schaufenster ›“ unter dem Gruppennamen: gleiche Höhe, Rand, Schrift und Füllung je
 * Look. Zeichen immer nach dem Text (Daria, 01.12.2026: „Icon immer nach Label“), auch das Zahnrad.
 */
export function BadgeButton({
  label,
  icon,
  glyph,
  accessibilityLabel,
  onPress,
  small,
}: {
  label: string;
  icon?: IconName;
  /** Eigenes Zeichen statt `icon`, z. B. Herz und Haus für „Feed“ */
  glyph?: ReactNode;
  /** Vorgelesener Text, wenn die Aufschrift allein zu knapp ist, z. B. mit dem Namen der Gruppe */
  accessibilityLabel?: string;
  onPress: () => void;
  /**
   * Eine Stufe kleiner, so groß wie die kleinen Knöpfe in „Struktur“ (HandButton `small`: 28 hoch, Rand 12, Schrift
   * klein), für Zeilen in Listen (Daria, 01.12.2026: „ungefähr dieselbe Größenordnung wie die kleinen Pillen in
   * Struktur“). Die Tippfläche bleibt mit hitSlop 44 hoch.
   */
  small?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? t(label)}
      onPress={onPress}
      hitSlop={small ? 8 : undefined}
      style={({ pressed }) => [styles.pill, small && styles.pillSmall, pressed && styles.pressed]}
    >
      <HandOutline line={pillLine()} width={fields.line} />
      <Text style={[styles.text, small && styles.textSmall]} numberOfLines={1}>
        {label}
      </Text>
      {glyph ?? (icon ? <Icon name={icon} size={12} color={color.text.primary} /> : null)}
    </Pressable>
  );
}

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
