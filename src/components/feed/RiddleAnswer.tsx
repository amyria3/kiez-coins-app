import { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { useStore } from '../../data/store';
import { errorText } from '../../data/remote';
import { normalizeGuess, RIDDLE_ANSWER_MAX } from '../../data/riddle';
import { t } from '../../data/texts';
import { useFocusColor } from '../../theme/signal';
import { color, size, space, text, themed } from '../../theme/tokens';
import { ComposerFrame, composerInput } from '../Composer';
import { Notice } from '../Content';
import { celebratePost } from '../HeartBurst';
import { IconButton } from '../IconButton';
import { Icon } from '../icons/Icon';
import { Text } from '../T';

/**
 * Eingabe der Lösung unter einem Rätsel (Daria, 10.12.2026). Dieselbe Zeile wie beim Kommentieren, mit dem Senden-Pfeil,
 * und jeder Versuch ist ein öffentlicher Kommentar („Lösungen einfach als öffentliche Kommentare abschicken“). Geprüft
 * wird auf dem Server; richtig geraten steht als „Gelöst!“ in den Kommentaren, der Post lädt mit Foto und Text neu und
 * das Herz platzt wie beim Posten. Falsch: Das Feld leert sich wie nach einem Kommentar, der Hinweis sagt, wo der
 * Versuch jetzt steht. Auf der Seite des Posts ersetzt es das Kommentarfeld (CommentSection `composer`).
 */
export function RiddleAnswer({
  challengeId,
  style,
  allow,
  inComments,
}: {
  challengeId: string;
  style?: object;
  /** Vor dem Senden, z. B. Kiez festlegen; false bricht ab */
  allow?: () => boolean;
  /** Steht unter den Kommentaren: Der Versuch ist gleich darüber zu sehen, der Hinweis sagt nur „noch nicht“ */
  inComments?: boolean;
}) {
  const { solveRiddle } = useStore();
  const focusColor = useFocusColor();
  const inputRef = useRef<TextInput>(null);
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; warning?: boolean } | undefined>();

  const send = async () => {
    if (busy) return;
    if (!normalizeGuess(value)) {
      setMessage({ text: t('Schreib Deine Lösung in das Feld.') });
      inputRef.current?.focus();
      return;
    }
    if (allow && !allow()) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await solveRiddle(challengeId, value);
      if (result.solved) {
        celebratePost();
        return;
      }
      if (result.retryAt) {
        const minutes = Math.max(1, Math.ceil((new Date(result.retryAt).getTime() - Date.now()) / 60_000));
        setMessage({ text: t('Du hast in dieser Stunde schon oft geraten. In {minutes} Minuten geht es weiter.', { minutes }), warning: true });
      } else {
        setValue('');
        setMessage({ text: inComments ? t('Das ist es noch nicht.') : t('Das ist es noch nicht. Dein Versuch steht jetzt in den Kommentaren.') });
      }
    } catch (error) {
      setMessage({ text: errorText(error), warning: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.block, style]}>
      <ComposerFrame variant="comment" focused={focused}>
        <TextInput
          ref={inputRef}
          style={composerInput}
          placeholder={t('Deine Lösung')}
          placeholderTextColor={color.text.placeholder}
          value={value}
          onChangeText={(next) => {
            setValue(next);
            if (message && !message.warning) setMessage(undefined);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={send}
          returnKeyType="send"
          submitBehavior="submit"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={RIDDLE_ANSWER_MAX}
          selectionColor={focusColor}
          editable={!busy}
          accessibilityLabel={t('Lösung des Rätsels')}
          {...(Platform.OS === 'web' ? ({ enterKeyHint: 'send' } as object) : null)}
        />
        <IconButton icon="submit" accessibilityLabel={t('Lösung prüfen')} onPress={send} iconSize={size.icon} />
      </ComposerFrame>
      {message ? <Notice message={message.text} variant={message.warning ? 'warning' : 'info'} feed /> : null}
    </View>
  );
}

/**
 * Gelöstes Rätsel (Daria, 12.12.2026: „eine Art Belohnungspost, den die Person bekommt“). Die Belohnung erscheint dort,
 * wo gelöst wurde: Der Post öffnet sich mit Bild und Text, darunter steht die Frage, damit klar bleibt, wofür es die
 * Belohnung gab. Wer das Rätsel gepostet hat, liest stattdessen, wer die Belohnung sieht.
 */
export function RiddleSolvedNote({ question, authorId, style }: { question: string; authorId: string; style?: object }) {
  const { currentUserId } = useStore();
  const mine = authorId === currentUserId;
  return (
    <View style={[styles.solved, style]}>
      <Text style={styles.question}>
        <Text style={styles.questionLabel}>{t('Rätsel')}: </Text>
        <Text noTranslate>{question}</Text>
      </Text>
      <View style={styles.solvedRow}>
        <Icon name="check" size={18} color={color.text.primary} />
        <Text style={styles.solvedText}>{mine ? 'Die Belohnung sehen nur die, die das Rätsel gelöst haben.' : 'Gelöst! Das ist Deine Belohnung.'}</Text>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  block: { gap: space[8] },
  solved: { gap: space[4] },
  question: { ...text.body, color: color.text.primary },
  questionLabel: { ...text.bodyStrong },
  // Haken und Text wie „Gelöst!“ in den Kommentaren (Comments.tsx, `solved`)
  solvedRow: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  solvedText: { ...text.body, color: color.text.secondary, flexShrink: 1 },
}));
