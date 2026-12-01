import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '../../data/texts';
import { themed, color, space, text } from '../../theme/tokens';
import { SwitchRow } from '../Form';
import { Text } from '../T';

/**
 * Hinweis unter Adresse, E-Mail, Telefon und jedem Link im Formular des Schaufensters. Er nennt, wer die Angabe sieht,
 * dahinter steht „ändern“ als unterstrichener Textlink (Daria, 2026-12-01: „ändern als Inline Link, also underlines.
 * Clicke ich auf Telefon zum bearbeiten oder auf ‚ändern‘, öffnet eine Switch“). Ein Tipp auf den Hinweis, auf
 * „ändern“ oder ins Feld (`reveal`) öffnet darunter den Schalter „Für alle sichtbar, auch im Web“. Er bleibt offen,
 * auch wenn das Feld den Fokus verliert, sonst verschwände er beim Antippen unter dem Finger.
 *
 * Die zwei Stufen (Daria, 2026-12-01: „Optionen sind ‚Für alle sichtbar, auch im Web‘ und ‚Nur sichtbar für …‘. Die
 * Weitergabe der Visitenkarte ist ne andere Nummer“): an heißt `reach`, aus heißt `limitedReach` (Team und
 * Follower:innen). Gespeichert wird „aus“ als `cardOnly`.
 * `note` steht als eigener Satz dahinter (z. B. Adresse ohne Ort auf der Landkarte).
 */
export function CardOnlyHint({
  cardOnly,
  reach,
  limitedReach,
  note,
  reveal,
  onChange,
}: {
  cardOnly: boolean;
  reach: string;
  limitedReach: string;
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
        {cardOnly ? limitedReach : reach}
        {open ? null : (
          <>
            {' '}
            <Text
              style={styles.change}
              accessibilityRole="button"
              accessibilityLabel={t('Ändern, wer die Angabe sieht')}
              onPress={() => setOpen(true)}
              suppressHighlighting
            >
              {t('ändern')}
            </Text>
          </>
        )}
      </Text>
      {note ? <Text style={styles.hint}>{note}</Text> : null}
      {open ? <SwitchRow label="Für alle sichtbar, auch im Web" value={!cardOnly} onValueChange={(on) => onChange(!on)} /> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: space[6] },
  hint: { ...text.caption, color: color.text.secondary },
  change: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
}));
