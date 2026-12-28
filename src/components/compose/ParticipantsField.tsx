import { StyleSheet } from 'react-native';

import type { Participation } from '../../data/remote';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup } from '@kiezcoins/ui/components/Form';
import { Stepper } from '@kiezcoins/ui/components/Stepper';
import { Text } from '@kiezcoins/ui/components/T';
import { COINS_MAX_PEOPLE } from '../../data/coins';

export const DEFAULT_PARTICIPATION: Participation = { max: 1, mode: 'open' };

/**
 * „Wie viele machen mit?“ und „Offen“ / „Auf Anfrage“ (Daria, 27.10.2026).
 * Die Erstellerin wählt die Höchstzahl; die App setzt keine feste Obergrenze, außer `limit` (Gruppengröße).
 * Mit Coins höchstens 10 Personen, der Betrag wird geteilt (Daria, 28.10.2026). „Offen“ und „Auf Anfrage“
 * gelten für Coins und Edensteine gleich.
 */
export function ParticipantsField({
  value,
  onChange,
  min = 1,
  limit,
  coins,
}: {
  value: Participation;
  onChange: (next: Participation) => void;
  /** Beim Bearbeiten: nie unter die Zahl der Teilnehmenden */
  min?: number;
  limit?: number;
  /** Belohnung in Coins: höchstens 10 Personen */
  coins?: boolean;
}) {
  const lower = Math.max(1, min);
  const upper = Math.min(limit ?? Number.MAX_SAFE_INTEGER, coins ? COINS_MAX_PEOPLE : Number.MAX_SAFE_INTEGER);
  const many = value.max > 1;
  return (
    <FieldGroup label="Wie viele machen mit?">
      <Stepper
        value={value.max}
        min={lower}
        max={upper}
        onChange={(max) => onChange({ ...value, max })}
        lessLabel={t('Eine Person weniger')}
        moreLabel={t('Eine Person mehr')}
      >
        <Text style={styles.valueText} accessibilityLiveRegion="polite">
          {value.max === 1 ? t('1 Person') : t('Bis zu {n} Personen', { n: value.max })}
        </Text>
      </Stepper>
      <ChipGroup>
        <Chip label="Offen" selected={value.mode === 'open'} onPress={() => onChange({ ...value, mode: 'open' })} />
        <Chip label="Auf Anfrage" selected={value.mode === 'approval'} onPress={() => onChange({ ...value, mode: 'approval' })} />
      </ChipGroup>
      <Text style={styles.secondary}>
        {value.mode === 'open'
          ? many
            ? 'Nachbar:innen, die die Challenge sehen, können direkt beitreten.'
            : 'Wer die Challenge sieht, nimmt sie direkt an.'
          : 'Nachbar:innen, die die Challenge sehen, können den Beitritt anfragen. Du entscheidest, wer beitritt.'}
      </Text>
      {many ? (
        <Text style={styles.secondary}>
          {coins
            ? 'Jede teilnehmende Person kann die Challenge für alle als erledigt melden. Die Coins werden geteilt. Mit Coins machen höchstens 10 Personen mit.'
            : 'Jede teilnehmende Person kann die Challenge für alle als erledigt melden. Jede Person bekommt alle Edensteine.'}
        </Text>
      ) : null}
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  valueText: { ...text.body, textAlign: 'center', color: color.text.primary },
  secondary: { ...text.caption, color: color.text.secondary },
}));
