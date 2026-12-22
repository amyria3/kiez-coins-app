import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { sendToKater, setKaterFocused, useKaterChat, type KaterModus } from '../../data/katerKi';
import { t } from '../../data/texts';
import { useFeature } from '../../data/unlock';
import { appLook } from '../../theme/look';
import { useFocusColor } from '../../theme/signal';
import { themed, color, radius, size, stroke } from '../../theme/tokens';
import { ComposerFrame, composerInput } from '../Composer';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, QuestionHint } from '../Content';
import { Icon } from '../icons/Icon';
import { IconButton } from '../IconButton';

const noop = () => {};

/**
 * Dem Kater schreiben (Maria Arkadieff, 2026-12-22): unter dem Kater in „Meine Struktur“, nach seinen Fragen zum Tag.
 * Eigene Nachrichten rechts wie gesendete Antworten, seine links in der Kater-Blase, darunter die Eingabezeile wie im
 * Chat. Dass er eine KI ist, steht schon im Feld (Hinweispflicht, KI-Verordnung Art. 50), was mit der Nachricht
 * passiert, in der Frage darunter, solange heute noch nichts geschrieben ist.
 */
export function KaterChat() {
  const on = useFeature('kater_ki');
  const { lines, waiting, unavailable } = useKaterChat();
  if (!on || unavailable) return null;
  return (
    <View>
      {lines.map((line, i) =>
        line.von === 'kater' ? (
          <View key={i} style={styles.change}>
            <KaterCard>{line.text}</KaterCard>
          </View>
        ) : (
          <View key={i} style={styles.change}>
            <ChatReply label={line.text} sent onPress={noop} />
          </View>
        ),
      )}
      {waiting ? (
        <View style={styles.change}>
          <KaterCard>…</KaterCard>
        </View>
      ) : null}
      <KaterComposer modus="helfer" style={styles.composer} />
    </View>
  );
}

/** Was mit der Nachricht passiert, je Modus (Hinweispflicht, KI-Verordnung Art. 50) */
const HINT: Record<KaterModus, string> = {
  helfer:
    'Der Kater ist eine KI, Claude von Anthropic. Er bekommt Deine Nachrichten von heute und die Aufgaben und Termine, die er dafür braucht. Er legt sie an, verschiebt und hakt sie ab. Löschen und Absagen machst Du selbst an der Karte. Wir speichern Deine Nachrichten nicht. Anthropic löscht sie in der Regel nach 30 Tagen und trainiert nicht damit.',
  gespraech:
    'Der Kater ist eine KI, Claude von Anthropic. Er bekommt nur Deine Nachrichten von heute auf dieser Seite, sonst nichts von Dir. Wir speichern sie nicht. Anthropic löscht sie in der Regel nach 30 Tagen und trainiert nicht damit.',
};

/** Dazu, wenn „Gesicht zeigen“ an ist (Einwilligung, KI-Verordnung Art. 50 Abs. 3) */
const FACE_HINT =
  'Tippst Du auf die Kamera, erkennt Dein Gerät Deinen Gesichtsausdruck. Der Kater bekommt nur diesen Ausdruck in ein paar Wörtern, etwa „ein Lächeln“, kein Bild, und rät daraus, wie Du wirkst. Das Gespräch verschwindet 12 Stunden nach Deiner letzten Nachricht.';

/**
 * Eingabezeile an den Kater wie im Chat, darunter die Frage „Was passiert mit meiner Nachricht?“, solange heute noch
 * nichts geschrieben ist. Für den Helfer in „Meine Struktur“ und das Gespräch auf der Kater-Seite.
 */
export function KaterComposer({
  modus,
  style,
  onCamera,
  cameraOn,
}: {
  modus: KaterModus;
  style?: StyleProp<ViewStyle>;
  /** „Gesicht zeigen“: Kamera vor „Senden“ wie im Chat (Maria Arkadieff, 2026-12-22), nur mit Einwilligung */
  onCamera?: () => void;
  /** Die Kamera läuft gerade */
  cameraOn?: boolean;
}) {
  const { lines, waiting } = useKaterChat(modus);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const focusColor = useFocusColor();
  const canSend = !!draft.trim() && !waiting;
  const send = () => {
    if (!canSend) return;
    sendToKater(draft, modus);
    setDraft('');
  };
  return (
    <View style={style}>
      <ComposerFrame variant="chat" focused={focused}>
        <TextInput
          style={composerInput}
          value={draft}
          onChangeText={setDraft}
          placeholder={t('Schreib dem KI-Kater')}
          placeholderTextColor={color.text.placeholder}
          selectionColor={focusColor}
          onFocus={() => {
            setFocused(true);
            setKaterFocused(true, modus);
          }}
          onBlur={() => {
            setFocused(false);
            setKaterFocused(false, modus);
          }}
          onSubmitEditing={send}
          submitBehavior="blurAndSubmit"
          returnKeyType="send"
          maxLength={1000}
          multiline
          numberOfLines={1}
          accessibilityLabel={t('Nachricht an den Kater schreiben')}
        />
        {onCamera ? (
          <IconButton
            icon="camera"
            accessibilityLabel={t('Dem Kater Dein Gesicht zeigen')}
            onPress={waiting || cameraOn ? noop : onCamera}
            iconSize={size.icon}
            style={styles.camera}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Senden')}
          onPress={send}
          disabled={!canSend}
          style={({ pressed }) => [styles.send, !canSend && (appLook.isMono ? styles.sendOffMono : styles.sendOff), pressed && styles.pressed]}
        >
          <Icon name="submit" size={size.icon * 0.8} color={appLook.isMono && !canSend ? color.text.primary : color.text.onAccent} />
        </Pressable>
      </ComposerFrame>
      {!lines.length ? (
        <View style={styles.hint}>
          <QuestionHint question="Was passiert mit meiner Nachricht?" answer={onCamera ? `${t(HINT[modus])} ${t(FACE_HINT)}` : HINT[modus]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Abstände wie in der Konversation des Katers: Wechsel des Sprechers mit dem größeren Abstand
  change: { marginTop: CHAT_GAP_CHANGE },
  composer: { marginTop: CHAT_GAP_CHANGE },
  hint: { marginTop: CHAT_GAP_SAME },
  // Senden wie im Chat (ChatThreadView)
  send: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.35 },
  sendOffMono: { backgroundColor: 'transparent', borderWidth: stroke.primary, borderColor: color.text.primary },
  pressed: { opacity: 0.7 },
  // Wie die Kamera im Chat (ChatThreadView)
  camera: { alignSelf: 'flex-end' },
}));
