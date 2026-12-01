import { View } from 'react-native';

import { isRtl } from '../data/texts';
import { color } from '../theme/tokens';
import { Icon } from './icons/Icon';
import { Pill } from './Pill';

/**
 * Pille mit Rand für Aktionen an einer Auswahl, z. B. „Gruppe verwalten“ mit Zahnrad und „Andere Gruppen zeigen“ mit
 * Pfeil (Daria, 01.12.2026). Seit 01.12.2026 die eine `Pill` in Variante `default`; der Name bleibt für die Importe.
 */
export const BadgeButton = Pill;

/** Klappt die Liste auf und zu: Pfeil runter heißt aufklappen, rauf zuklappen */
export function ListToggle({ open, showLabel, closeLabel, onPress }: { open: boolean; showLabel: string; closeLabel: string; onPress: () => void }) {
  // chevron-right ist in Arabisch und Hebräisch gespiegelt
  const turn = (open ? -90 : 90) * (isRtl() ? -1 : 1);
  return (
    <Pill
      label={open ? closeLabel : showLabel}
      expanded={open}
      onPress={onPress}
      glyph={
        <View style={{ transform: [{ rotate: `${turn}deg` }] }}>
          <Icon name="chevron-right" size={14} color={color.text.primary} />
        </View>
      }
    />
  );
}
