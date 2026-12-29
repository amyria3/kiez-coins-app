import { StyleSheet, View } from 'react-native';

import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { themed, color, radius, space, withAlpha, text } from '@kiezcoins/ui/theme/tokens';

/**
 * Markierung eines Posts aus einer Erinnerung (Daria, 2026-11-10): Pille mit Zeichen, Text und Fortschritt,
 * z. B. „⏱ joggen gehen 1/4“. Hebt sich von #vorher und @Erwähnungen ab.
 */
export function RoutinePill({ label }: { label: string }) {
  return (
    <View style={styles.pill} accessible accessibilityLabel={label}>
      <Icon name="clock-filled" size={14} color={color.routine.pill} />
      <Text noTranslate style={styles.text} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Ausnahme zur Flex-Regel: Eine Pille ist so breit wie ihre Beschriftung und steht an der linken Linie, sie füllt nie die Zeile
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[6],
    minHeight: 28,
    paddingHorizontal: space[12],
    borderRadius: radius.full,
    backgroundColor: withAlpha(color.accent.primary, 0.18),
  },
  text: { ...text.labelSm, color: color.routine.pill },
}));
