import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '../../data/texts';
import { themed, color, space, text } from '../../theme/tokens';
import { SwitchRow } from '../Form';
import { Text } from '../T';

/**
 * Hinweis unter Adresse, E-Mail, Telefon und jedem Link im Formular des Schaufensters (Daria, 2026-12-01: „You should
 * be able to turn them to only visible via direct contact share / digital Business Card“). Er nennt, wer die Angabe
 * sieht, dahinter steht „ändern“ als unterstrichener Textlink (Daria, 2026-12-01: „ändern als Inline Link, also
 * underlines. Clicke ich auf Telefon zum bearbeiten oder auf ‚ändern‘, öffnet eine Switch“). Ein Tipp auf „ändern“ oder
 * auf den Hinweis selbst oder ins Feld (`reveal`) öffnet darunter den Schalter „Nur auf Deiner Visitenkarte“. Er bleibt offen, auch wenn das Feld
 * den Fokus verliert, sonst verschwände er beim Antippen unter dem Finger.
 * `reach` ist der Satz für Seite und Karte (je nach Sichtbarkeit des Schaufensters), `cardReach` der für „nur Karte“.
 * `note` steht als eigener Satz dahinter (z. B. Adresse ohne Ort auf der Landkarte).
 */
export function CardOnlyHint({
  cardOnly,
  reach,
  cardReach,
  note,
  reveal,
  onChange,
}: {
  cardOnly: boolean;
  reach: string;
  cardReach: string;
  note?: string;
  /** Das Feld darüber hat den Fokus: Schalter zeigen */
  reveal?: boolean;
  onChange: (cardOnly: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (reveal) setOpen(true);
  }, [reveal]);
  return (
    <View style={styles.wrap}>
      <Text style={styles.hint} onPress={open ? undefined : () => setOpen(true)} suppressHighlighting>
        {cardOnly ? cardReach : reach}
        {open ? null : (
          <>
            {' '}
            <Text
              style={styles.change}
              accessibilityRole="button"
              accessibilityLabel={t('Ändern, wo die Angabe steht')}
              onPress={() => setOpen(true)}
              suppressHighlighting
            >
              {t('ändern')}
            </Text>
          </>
        )}
      </Text>
      {note ? <Text style={styles.hint}>{note}</Text> : null}
      {open ? <SwitchRow label="Nur auf Deiner Visitenkarte" value={cardOnly} onValueChange={onChange} /> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: space[6] },
  hint: { ...text.caption, color: color.text.secondary },
  change: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
}));
