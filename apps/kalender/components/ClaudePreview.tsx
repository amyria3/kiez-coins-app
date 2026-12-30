import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { outgoing, piecesOf, toggle, type Labels, type Outgoing } from '@kiezcoins/daten/data/messagePrivacy';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { Text } from '@kiezcoins/ui/components/T';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Vor „Mit Claude probieren“: zeigt genau den Text, der an Claude geht (Maria Arkadieff, 2026-12-30: persönliche
 * Informationen „müssen vorher rausgeschnitten werden“). Nummern, Mails, Links, erkannte Namen und Gesundheitsangaben
 * stehen schon als Platzhalter da; jedes Wort lässt sich antippen und entfernen, ein Platzhalter antippen schickt das
 * Wort doch mit. Gilt für Text- und Sprachnachrichten, beide kommen hier als Text an.
 */
export function ClaudePreview({ message, askConsent, busy, onSend, onCancel }: { message: string; askConsent: boolean; busy: boolean; onSend: (send: Outgoing) => void; onCancel: () => void }) {
  const [pieces, setPieces] = useState(() => piecesOf(message));
  const labels: Labels = { person: t('Person'), phone: t('Telefon'), mail: t('Mail'), link: t('Link'), word: t('Wort') };
  const send = useMemo(() => outgoing(pieces, labels), [pieces, labels.person]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.all}>
      <Notice message={t('Das geht an Claude. Markiertes bleibt auf Deinem Telefon. Tipp auf ein Wort, um es auch zu entfernen.')} />
      <Text style={styles.message} selectable={false}>
        {pieces.map((p, i) =>
          p.hide ? (
            <Text key={i} style={styles.hidden} onPress={() => setPieces((prev) => toggle(prev, i))} accessibilityRole="button" accessibilityLabel={t('{word} wieder mitschicken', { word: send.shown[i] ?? '' })}>
              {send.shown[i]}
            </Text>
          ) : p.word ? (
            <Text key={i} onPress={() => setPieces((prev) => toggle(prev, i))}>
              {p.text}
            </Text>
          ) : (
            p.text
          ),
        )}
      </Text>
      {askConsent ? <Notice message={t('Um die Nachricht auswerten zu können, schickt KiezCoins diesen Text an Anthropic, den Anbieter von Claude. Namen und Gesundheitsangaben erkennt die App nicht immer. KiezCoins speichert den Text nicht.')} /> : null}
      <View style={styles.actions}>
        <Button label="An Claude schicken" busy={busy} onPress={() => onSend(send)} />
        <Button label="Abbrechen" variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[16] },
    message: { ...text.body, color: color.text.primary },
    hidden: { color: color.text.secondary, backgroundColor: color.line.hairline },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  }),
);
