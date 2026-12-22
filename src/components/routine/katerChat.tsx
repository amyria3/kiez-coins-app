import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { sendToKater, setKaterFocused, useKaterChat } from '../../data/katerKi';
import { t } from '../../data/texts';
import { useFeature } from '../../data/unlock';
import { appLook } from '../../theme/look';
import { useFocusColor } from '../../theme/signal';
import { themed, color, radius, size, stroke } from '../../theme/tokens';
import { ComposerFrame, composerInput } from '../Composer';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, QuestionHint } from '../Content';
import { Icon } from '../icons/Icon';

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
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const focusColor = useFocusColor();
  if (!on || unavailable) return null;
  const canSend = !!draft.trim() && !waiting;
  const send = () => {
    if (!canSend) return;
    sendToKater(draft);
    setDraft('');
  };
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
      <ComposerFrame variant="chat" focused={focused} style={styles.composer}>
        <TextInput
          style={composerInput}
          value={draft}
          onChangeText={setDraft}
          placeholder={t('Schreib dem KI-Kater')}
          placeholderTextColor={color.text.placeholder}
          selectionColor={focusColor}
          onFocus={() => {
            setFocused(true);
            setKaterFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
            setKaterFocused(false);
          }}
          onSubmitEditing={send}
          submitBehavior="blurAndSubmit"
          returnKeyType="send"
          maxLength={1000}
          multiline
          numberOfLines={1}
          accessibilityLabel={t('Nachricht an den Kater schreiben')}
        />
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
          <QuestionHint
            question="Was passiert mit meiner Nachricht?"
            answer="Der Kater ist eine KI, Claude von Anthropic. Er bekommt Deine Nachrichten von heute und die Aufgaben und Termine, die er dafür braucht. Er legt sie an, verschiebt und hakt sie ab. Löschen und Absagen machst Du selbst an der Karte. Wir speichern Deine Nachrichten nicht. Anthropic löscht sie in der Regel nach 30 Tagen und trainiert nicht damit."
          />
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
}));
