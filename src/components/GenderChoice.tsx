import { View } from 'react-native';

import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { RadioOption } from '@kiezcoins/ui/components/Form';
import { Text } from '@kiezcoins/ui/components/T';
import { genders } from '../data/format';
import type { Gender } from '../data/types';
import { color, space, text } from '@kiezcoins/ui/theme/tokens';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Auswahl „er“, „sie“ oder „unbestimmt (Person)“ (Daria, 24.10.2026). Steht im Onboarding auf der Seite
 * „Deckname“ und unter Dein Konto › Persönliche Angaben › Grammatisches Geschlecht.
 */
export function GenderChoice({ value, onChange }: { value: Gender; onChange: (g: Gender) => void }) {
  return (
    <FieldGroup label="Grammatisches Geschlecht">
      <View style={{ gap: space[8] }}>
        {genders.map((g) => (
          <RadioOption key={g.key} label={t(g.label)} selected={value === g.key} onPress={() => onChange(g.key)} />
        ))}
      </View>
      <Text style={{ ...text.caption, color: color.text.secondary }}>
        Danach richten sich Wörter wie „Gründer“, „Gründerin“ oder „Gründer:in“. Andere sehen Deine Wahl nur an diesen Wörtern.
      </Text>
    </FieldGroup>
  );
}
