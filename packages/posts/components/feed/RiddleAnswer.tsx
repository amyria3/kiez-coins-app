import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { usePostEnv } from '../../env';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { normalizeGuess, RIDDLE_ANSWER_MAX } from '../../data/riddle';
import { t } from '@kiezcoins/sprache/texts';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { color, radius, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { ComposerFrame, composerStyles } from '../Composer';
import type { RiddleReward } from '../../data/types';
import { Notice } from '@kiezcoins/ui/components/Content';
import { POST_PHOTO_ASPECT } from '../PhotoFields';
import { PhotoTextOverlay } from '../PhotoText';
import { StickerOverlay } from '../sticker/StickerLayer';
import { SheetPager } from '../TextSheets';
import { celebratePost } from '../HeartBurst';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Text } from '@kiezcoins/ui/components/T';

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
  const { solveRiddle } = usePostEnv();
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
          style={composerStyles.input}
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
 * Belohnung eines Rätsels als Kommentar der Krabbe (Daria, 2026-12-12: „Kommentar der Krabbe, der eben nur bei Dir
 * sichtbar ist“). Der Post bleibt das Rätselblatt; die Belohnung steht in einer Blase der Krabbe: Blätter mit Schrift,
 * oder Foto mit Stickern und Text darauf, darunter der Belohnungstext. Die Daten liefert nur `riddles` (RLS: Autor:in und
 * Lösende), deshalb erscheint die Blase bei niemandem sonst. Ohne Erfolgsmeldung (Daria, 2026-12-12); die Zeile sagt,
 * wer die Blase sieht, Privatheit steht dort, wo sie wirkt.
 */
export function RiddleRewardComment({ reward, authorId, style }: { reward: RiddleReward; authorId: string; style?: object }) {
  const { currentUserId } = usePostEnv();
  const [w, setW] = useState(0);
  const own = authorId === currentUserId;
  // Wortlaut von Daria (2026-12-12); in Klammern darunter, wer die Nachricht sieht
  const message = own
    ? t('Das bekommt, wer Dein Rätsel löst. Sehen können es nur Du und alle, die es gelöst haben.')
    : t('Richtig gelöst, herzlichen Glückwunsch! Die anderen raten weiter.');
  const pages = reward.pages?.length ? reward.pages : undefined;
  return (
    <View style={style}>
      <Notice message={message}>
        {own ? null : <Text style={styles.audience}>(nur Du und die Person, die das Rätsel gepostet hat, sehen diese Nachricht)</Text>}
        <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={styles.reward}>
          {pages && w ? <SheetPager pages={pages} width={w} fontKey={reward.sheetFont} stickers={reward.stickers} /> : null}
          {!pages && reward.image ? (
            <View style={styles.photo}>
              <Image source={reward.image} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={t('Bild als Belohnung')} />
              <StickerOverlay stickers={reward.stickers} />
              <PhotoTextOverlay value={reward.photoText} />
            </View>
          ) : null}
          {!pages && reward.text ? (
            <Text noTranslate style={styles.rewardText}>
              {reward.text}
            </Text>
          ) : null}
        </View>
      </Notice>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  block: { gap: space[8] },
  reward: { gap: space[8] },
  // Foto im Format, in dem es beim Erstellen zugeschnitten und beklebt wurde (POST_PHOTO_ASPECT), damit die Sticker
  // an derselben Stelle sitzen; Ecken wie die Blätter
  photo: { width: '100%', aspectRatio: POST_PHOTO_ASPECT, borderRadius: radius.post, overflow: 'hidden' },
  rewardText: { ...text.bodyDarkOnColor, color: color.system.text },
  audience: { ...text.caption, color: color.system.text },
}));
