import { useCallback, useState } from 'react';
import { Alert, AppState, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { ComposerFrame, ComposerSend, composerStyles, useGrowingInput } from '@kiezcoins/posts/components/Composer';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { ChatBubble } from '@kiezcoins/ui/components/ChatBubble';
import { MAX_FONT_SCALE } from '@kiezcoins/ui/components/T';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { color, space, themed } from '@kiezcoins/ui/theme/tokens';

import { errorText, messages, write, type Message } from '../lib/notfall';

/** Wie oft nachgesehen wird, solange die Seite offen und die App im Vordergrund ist (Aufrufgrenze, 2026-12-30) */
const POLL_MS = 10_000;

/**
 * Unterhaltung zwischen Person und Vertrauensperson (Maria Arkadieff, 2026-12-30: „Ich sollte mit ihm / ihr schreiben
 * können“). Blasen und Eingabezeile wie im Chat von KiezCoins (`ChatBubble`, `ComposerFrame`). `mit`: als
 * Vertrauensperson die Unterhaltung mit dieser Person, ohne die eigene mit der Vertrauensperson. `name` nur für eine Person
 * mit Namen; ohne ihn steht „Nachricht an Deine Vertrauensperson“ als eigener Satz (2026-12-30: eingesetzt stand der
 * Name mit großem Anfangsbuchstaben und im falschen Fall mitten im Satz).
 */
export function Conversation({ mit, name }: { mit?: string; name?: string }) {
  const [list, setList] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const focusColor = useFocusColor();
  const grow = useGrowingInput(draft, 5);

  const load = useCallback(() => {
    messages(mit).then((r) => setList(r.nachrichten), () => {});
  }, [mit]);
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') load();
      }, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    try {
      await write(body, mit);
      load();
    } catch (e) {
      setDraft(body);
      Alert.alert(t('Nicht gesendet'), errorText(e));
    }
  };

  const time = (iso: string) => new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });
  return (
    <View style={styles.box}>
      <View style={styles.list}>
        {list.map((m) => (
          <ChatBubble key={m.id} mine={m.eigene} seed={m.id.length + m.text.length} body={m.text} meta={time(m.zeit)} />
        ))}
      </View>
      <ComposerFrame variant="chat" focused={focused}>
        <TextInput
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[composerStyles.input, grow.style]}
          onContentSizeChange={grow.onContentSizeChange}
          onLayout={grow.onLayout}
          {...grow.webRows}
          value={draft}
          onChangeText={setDraft}
          placeholder={name ? t('Nachricht an {name}', { name }) : t('Nachricht an Deine Vertrauensperson')}
          placeholderTextColor={color.text.placeholder}
          selectionColor={focusColor}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline
          maxLength={1000}
          accessibilityLabel={t('Nachricht schreiben')}
        />
        <ComposerSend canSend={!!draft.trim()} onPress={() => void send()} accessibilityLabel={t('Senden')} />
        {grow.mirror}
      </ComposerFrame>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: space[12] },
    list: { gap: space[6] },
  }),
);
