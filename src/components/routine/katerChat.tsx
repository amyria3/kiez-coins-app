import { useState } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '../T';

import { lineLabel, sendToKater, setKaterFocused, useKaterChat, useKaterOffline, type KaterLine, type KaterModus } from '../../data/katerKi';
import { t } from '../../data/texts';
import { useFeature } from '../../data/unlock';
import { useFocusColor } from '../../theme/signal';
import { themed, color, size, space, text } from '../../theme/tokens';
import { ComposerFrame, ComposerSend, composerInput, useGrowingInput } from '../Composer';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, QuestionHint } from '../Content';
import { IconButton } from '../IconButton';
import { DOUBLE_ENTER, doubleEnterText } from '../../lib/doubleEnter';

const noop = () => {};

/**
 * Was der Kater offline sagt (Vorschlag, Marias Wortlaut steht aus): im Gespräch in seiner Blase, in „Meine Struktur“
 * als Zeile über der Eingabe. Er nimmt die Nachricht trotzdem an, sie bleibt ungelesen, bis er zurück ist.
 */
export const KATER_OFFLINE = 'Bin gerade offline. Schreib mir trotzdem, ich lese alles, sobald ich zurück bin.';

/**
 * Dem Kater schreiben (Maria Arkadieff, 2026-12-22): unter dem Kater in „Meine Struktur“, nach seinen Fragen zum Tag.
 * Eigene Nachrichten rechts wie gesendete Antworten, seine links in der Kater-Blase, darunter die Eingabezeile wie im
 * Chat. Dass er eine KI ist, steht schon im Feld (Hinweispflicht, KI-Verordnung Art. 50), was mit der Nachricht
 * passiert, in der Frage darunter, solange heute noch nichts geschrieben ist.
 */
export function KaterChat() {
  const on = useFeature('kater_ki');
  const { lines, waiting, unavailable } = useKaterChat();
  const offline = useKaterOffline();
  if (!on || unavailable) return null;
  return (
    <View>
      <KaterLines lines={lines} />
      {offline ? <Text style={styles.offline}>{t(KATER_OFFLINE)}</Text> : null}
      {waiting ? (
        <View style={styles.change}>
          <KaterCard>…</KaterCard>
        </View>
      ) : null}
      <KaterComposer modus="helfer" style={styles.composer} />
    </View>
  );
}

/** Nachrichten an den Kater und seine Antworten: eigene rechts wie gesendete Antworten, seine links in der Kater-Blase */
export function KaterLines({ lines }: { lines: KaterLine[] }) {
  return (
    <>
      {lines.map((line, i) =>
        line.von === 'kater' ? (
          <View key={i} style={styles.change}>
            <KaterCard>{line.text}</KaterCard>
          </View>
        ) : (
          <View key={i} style={lines[i - 1]?.von === 'ich' ? styles.same : styles.change}>
            <ChatReply label={lineLabel(line.text)} sent onPress={noop} />
            {/* Offline ohne Guthaben (Maria Arkadieff, 2026-12-23): „sie werden als ungelesen angezeigt“, unter der
                letzten ungelesenen wie „Zugestellt“ in Messengern */}
            {line.ungelesen && !lines[i + 1]?.ungelesen ? <Text style={styles.unread}>{t('Ungelesen')}</Text> : null}
          </View>
        ),
      )}
    </>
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
  'Tippst Du auf die Kamera, erkennt Dein Gerät Deinen Gesichtsausdruck. Der Kater bekommt nur diesen Ausdruck in ein paar Wörtern, zum Beispiel „ein Lächeln“. Das Cat The Käptn Modell errät daraus, wie es Dir möglicherweise geht. Bilder verlassen Dein Gerät nicht. Das Gespräch verschwindet 12 Stunden nach Deiner letzten Nachricht.';

/**
 * Eingabezeile an den Kater wie im Chat, darunter die Frage „Wie funktioniert das?“, solange heute noch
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
  const grow = useGrowingInput();
  const canSend = !!draft.trim() && !waiting;
  const send = (text = draft) => {
    if (!text.trim() || waiting) return;
    sendToKater(text, modus);
    setDraft('');
  };
  const change = (next: string) => {
    const done = DOUBLE_ENTER ? doubleEnterText(draft, next) : null;
    if (done !== null) send(done);
    else setDraft(next);
  };
  return (
    <View style={style}>
      <ComposerFrame
        variant="chat"
        focused={focused}
        before={
          onCamera ? (
            <IconButton
              icon="camera"
              accessibilityLabel={t('Dem Kater Dein Gesicht zeigen')}
              onPress={waiting || cameraOn ? noop : onCamera}
              iconSize={size.icon}
            />
          ) : undefined
        }
      >
        <TextInput
          style={[composerInput, grow.style]}
          onContentSizeChange={grow.onContentSizeChange}
          value={draft}
          onChangeText={change}
          placeholder={t('Mit Cat The Käptn schreiben')}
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
          onSubmitEditing={() => send()}
          submitBehavior="blurAndSubmit"
          returnKeyType="send"
          maxLength={1000}
          multiline
          numberOfLines={1}
          accessibilityLabel={t('Nachricht an den Kater schreiben')}
        />
        <ComposerSend canSend={canSend} onPress={() => send()} accessibilityLabel={t('Senden')} />
      </ComposerFrame>
      {!lines.length ? (
        <View style={styles.hint}>
          <QuestionHint question="Wie funktioniert das?" answer={onCamera ? `${t(HINT[modus])} ${t(FACE_HINT)}` : HINT[modus]} />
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
  same: { marginTop: CHAT_GAP_SAME },
  // „Ungelesen“ rechts unter der eigenen Blase, klein wie die Zeit in der Chatliste
  unread: { ...text.caption, color: color.text.secondary, textAlign: 'right', marginTop: space[4] },
  offline: { ...text.caption, color: color.text.secondary, marginTop: CHAT_GAP_CHANGE },
  pressed: { opacity: 0.7 },
}));
