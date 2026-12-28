import { StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { LivingCrystal } from '@kiezcoins/ui/components/icons/Brand';
import { Stepper } from '@kiezcoins/ui/components/Stepper';
import { Text } from '@kiezcoins/ui/components/T';

export const EDENSTEINE_MIN = 1;
export const EDENSTEINE_MAX = 10;

/**
 * Minus, ein lebendiger Edenstein mit Zahl, Plus. 1 bis 10 Edensteine.
 * Gruppenaufgabe und We-Challenge im Kiez (Daria, 27.10.2026: Edensteine sind die ideelle Währung).
 */
export function EdensteinStepper({ value, onChange, seed }: { value: number; onChange: (n: number) => void; seed: string }) {
  return (
    <Stepper
      value={value}
      min={EDENSTEINE_MIN}
      max={EDENSTEINE_MAX}
      onChange={onChange}
      lessLabel={t('Ein Edenstein weniger')}
      moreLabel={t('Ein Edenstein mehr')}
    >
      <View style={styles.value} accessible accessibilityLabel={t('{edensteine} Edensteine', { edensteine: value })}>
        {/* Ein einzelner, lebendiger Edenstein statt des Haufens (Daria, 22.10.2026) */}
        <View style={styles.crystal}>
          <View style={styles.crystalFloat}>
            <LivingCrystal height={48} seed={seed} />
          </View>
        </View>
        <Text style={styles.valueText}>{value}</Text>
      </View>
    </Stepper>
  );
}

const styles = themed(() => StyleSheet.create({
  crystal: { width: 30, height: 30, alignItems: 'center' },
  crystalFloat: { position: 'absolute', top: (30 - 48) / 2 },
  value: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8] },
  // Zahl in Textfarbe, damit sie neben dem bunten Stein ruhig bleibt (Daria, 24.10.2026)
  valueText: { ...text.metric, color: color.text.primary },
}));
