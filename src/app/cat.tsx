import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import { KaterStage } from '../components/KaterStage';
import { KeyboardArea } from '../components/Keyboard';
import { NavigationBar } from '../components/NavigationBar';
import { StageColumn } from '../components/Stage';
import { useKater } from '../components/useKater';
import { CHAT_GAP_CHANGE, ChatReply } from '../components/Content';
import { KaterComposer } from '../components/routine/katerChat';
import { useKaterChat } from '../data/katerKi';
import { useFeature } from '../data/unlock';
import { useAppDimensions, usePageGutter } from '../theme/layout';
import { themed, color, space, groundStyle } from '../theme/tokens';
import { useGoBack } from '../lib/goBack';
import { useLook } from '../theme/look';

const noop = () => {};
/** Platz für Navigationsleiste, Blase, Knöpfe, Eingabezeile und Abstände, wenn man mit dem Kater spricht */
const TALK_ROOM = 560;
const STAGE_RATIO = 1696 / 1300;
const STAGE_MIN = 160;
const PSST = { text: 'Psst. Sage mal Hallo.', aktion: 'brille' as const };

/**
 * Route `cat`: dem Kater Hallo sagen. Er fegt, winkt, schiebt die Brille runter und klopft Sprüche.
 * Darunter spricht man mit ihm (Maria Arkadieff, 2026-12-22: „Ich will eigentlich, dass man mit ihm sprechen kann“):
 * Seine Antwort steht in der Sprechblase, dazu macht er die Bewegung, die die KI gewählt hat. „Hallo sagen“ und
 * „Noch ein Spruch“ holen weiter Sprüche aus Marias Spruchdatei, ohne KI. Die Blase zeigt, was zuletzt kam.
 */
export default function Kater() {
  useLook();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const { width, height } = useAppDimensions();
  const gutter = usePageGutter();
  const talkChat = useKaterChat('gespraech');
  // Wer mit ihm spricht, wird nicht von selbst unterbrochen: kein Spruch nach 12 Sekunden Ruhe
  const kater = useKater(null, talkChat.lines.length || talkChat.focused ? 0 : 12000);
  const talkOn = useFeature('kater_ki');
  const chat = talkChat;
  const talking = talkOn && !chat.unavailable;
  // Was zuletzt kam, steht in der Blase: Spruch aus der Datei oder Antwort im Gespräch
  const [fromChat, setFromChat] = useState(false);
  useEffect(() => {
    if (chat.take) setFromChat(true);
  }, [chat.take]);
  useEffect(() => {
    if (kater.take) setFromChat(false);
  }, [kater.take]);
  useEffect(() => {
    if (chat.waiting) setFromChat(true);
  }, [chat.waiting]);
  const lastKater = [...chat.lines].reverse().find((l) => l.von === 'kater')?.text;
  const lastMine = [...chat.lines].reverse().find((l) => l.von === 'ich');
  // Ein Objekt je Inhalt: Die Bühne spielt ihre Bewegung neu, sobald sich `saying` ändert, nicht bei jedem Tastendruck
  const saying = useMemo(
    () =>
      fromChat && chat.waiting
        ? { text: '…', aktion: 'brille' as const }
        : fromChat && lastKater
          ? { text: lastKater, aktion: chat.aktion }
          : (kater.spruch ?? PSST),
    [fromChat, chat.waiting, lastKater, chat.aktion, kater.spruch],
  );
  // Im Gespräch passen Blase, Kater, Knöpfe und Eingabezeile auf einen Bildschirm: Der Kater wird dafür bei wenig
  // Höhe kleiner (Höhe der Figur ≈ 1,3 × Breite, TALK_ROOM ist der Platz für alles andere), nie kleiner als STAGE_MIN
  const stageWidth = Math.min(width * 0.78, 340, talking ? Math.max(STAGE_MIN, (height - insets.top - insets.bottom - TALK_ROOM) / STAGE_RATIO) : Infinity);
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavigationBar title="Cat The Käptn" variant="back" onLeadingPress={goBack} />
      {/* Eingabe an den Kater: Die Seite rückt über die Tastatur wie alle Seiten mit Eingabefeld (Keyboard.tsx) */}
      <KeyboardArea style={styles.fill}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingBottom: insets.bottom + space[24] }]}>
        <StageColumn gap={space[24]}>
        <KaterStage
          width={stageWidth}
          saying={saying}
          take={kater.take + chat.take}
          onPress={kater.noch}
        />
        <StageColumn gap={space[8]}>
          <Button label="Hallo sagen" icon="hallo" onPress={kater.hallo} />
          <Button label="Noch ein Spruch" variant="secondary" onPress={kater.noch} />
        </StageColumn>
        {talking ? (
          <View>
            {lastMine ? <ChatReply label={lastMine.text} sent onPress={noop} /> : null}
            <KaterComposer modus="gespraech" style={lastMine ? styles.afterMine : undefined} />
          </View>
        ) : null}
        </StageColumn>
      </ScrollView>
      </KeyboardArea>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  // Bühne: Rand aus `usePageGutter()`, Breite und Achse gibt `StageColumn` (Flex-Regel, Daria, 2026-12-03)
  // Oben Luft, damit die schräg gezeichnete Sprechblase bei langen Antworten nicht am Rand abgeschnitten wird
  content: { flexGrow: 1, justifyContent: 'center', paddingTop: space[16] },
  // Abstand zwischen der eigenen Nachricht und der Eingabezeile wie im Gespräch des Katers
  afterMine: { marginTop: CHAT_GAP_CHANGE },
  fill: { flex: 1 },
}));
