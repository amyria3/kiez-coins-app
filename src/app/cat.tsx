import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';

import { Button } from '../components/Button';
import { CHAT_GAP_CHANGE } from '../components/Content';
import { KaterStage } from '../components/KaterStage';
import { KeyboardArea } from '../components/Keyboard';
import { NavigationBar } from '../components/NavigationBar';
import { StageColumn } from '../components/Stage';
import { useKater } from '../components/useKater';
import { KaterComposer, KaterLines } from '../components/routine/katerChat';
import { faceErrorLine, useFaceLook, type FaceResult } from '../components/routine/katerLook';
import { faceMessage } from '../data/faceExpression';
import { useFaceLookAvailable } from '../data/faceLook';
import { earlierLines, sendToKater, TELL_MESSAGE, useKaterChat } from '../data/katerKi';
import { useFeature } from '../data/unlock';
import { DESKTOP_MENU_WIDTH, useAppDimensions, useDesktop, usePageGutter } from '../theme/layout';
import { themed, color, space, groundStyle } from '../theme/tokens';
import { useGoBack } from '../lib/goBack';
import { useLook } from '../theme/look';

/** Platz für Navigationsleiste, Blase, Knöpfe, Eingabezeile, Hinweis und Abstände, wenn man mit dem Kater spricht */
const TALK_ROOM = 560;
const STAGE_RATIO = 1696 / 1300;
const STAGE_MIN = 160;
const noop = () => {};
const PSST = { text: 'Psst. Sage mal Hallo.', aktion: 'brille' as const };
/** Wer über „Lust auf einen Plausch?“ aus dem „Moin! Wie geht’s?“ kommt, hat schon Hallo gesagt (Maria Arkadieff, 2026-12-22) */
const AFTER_MOIN = { text: 'Schön, dass Du mitgekommen bist. Miau!', aktion: 'winken' as const };

/**
 * Route `cat`: dem Kater Hallo sagen. Er fegt, winkt, schiebt die Brille runter und klopft Sprüche.
 * Darunter spricht man mit ihm (Maria Arkadieff, 2026-12-22: „Ich will eigentlich, dass man mit ihm sprechen kann“):
 * Seine Antwort steht in der Sprechblase, dazu macht er die Bewegung, die die KI gewählt hat. „Hallo sagen“ holt
 * weiter Sprüche aus Marias Spruchdatei, ohne KI. „Erzähl mir was“ fragt im Gespräch die KI nach einer Tatsache aus
 * Anthropologie oder Kulturgeschichte; ohne Gespräch steht dort „Noch ein Spruch“ aus der Datei. Die Blase zeigt, was zuletzt kam.
 */
export default function Kater() {
  useLook();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const { width, height } = useAppDimensions();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  const { von } = useLocalSearchParams<{ von?: string }>();
  const talkChat = useKaterChat('gespraech');
  const talkOn = useFeature('kater_ki');
  const chat = talkChat;
  const talking = talkOn && !chat.unavailable;
  // „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22): Die Kamera erkennt den Ausdruck auf dem Gerät, nur der geht als
  // Nachricht an das Gesprächsmodell, und der Kater rät, wie die Person wirkt. Kamerafehler sagt er selbst, ohne Modell.
  const faceOn = useFaceLookAvailable() && talking;
  const [faceError, setFaceError] = useState<string | null>(null);
  const onFace = useCallback((r: FaceResult) => {
    if ('expression' in r) sendToKater(faceMessage(r.expression), 'gespraech');
    else setFaceError(faceErrorLine(r.error));
  }, []);
  const face = useFaceLook(onFace);
  const tell = useCallback(() => sendToKater(TELL_MESSAGE, 'gespraech'), []);
  // Wer mit ihm spricht oder sich anschauen lässt, wird nicht von selbst unterbrochen: kein Spruch nach 12 Sekunden Ruhe
  const kater = useKater(null, talkChat.lines.length || talkChat.focused || face.looking ? 0 : 12000);
  // Was zuletzt kam, steht in der Blase: Spruch aus der Datei oder Antwort im Gespräch
  const [fromChat, setFromChat] = useState(false);
  useEffect(() => {
    if (chat.take) setFromChat(true);
  }, [chat.take]);
  useEffect(() => {
    if (kater.take) setFromChat(false);
  }, [kater.take]);
  useEffect(() => {
    if (chat.waiting || face.looking) setFromChat(true);
  }, [chat.waiting, face.looking]);
  // Eine Meldung zur Kamera gilt, bis wieder jemand spricht
  useEffect(() => {
    setFaceError(null);
  }, [chat.take, kater.take, face.looking]);
  const earlier = useMemo(() => earlierLines(chat.lines), [chat.lines]);
  const lastKater = [...chat.lines].reverse().find((l) => l.von === 'kater')?.text;
  // Ein Objekt je Inhalt: Die Bühne spielt ihre Bewegung neu, sobald sich `saying` ändert, nicht bei jedem Tastendruck
  const saying = useMemo(
    () =>
      faceError
        ? { text: faceError, aktion: 'brille' as const }
        : fromChat && (chat.waiting || face.looking)
          ? { text: '…', aktion: 'brille' as const }
          : fromChat && lastKater
            ? { text: lastKater, aktion: chat.aktion }
            : (kater.spruch ?? (von === 'moin' ? AFTER_MOIN : PSST)),
    [faceError, fromChat, chat.waiting, face.looking, lastKater, chat.aktion, kater.spruch, von],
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
        <StageColumn gap={space[24]} style={desktop && styles.deskColumn}>
        <KaterStage
          width={stageWidth}
          saying={saying}
          take={kater.take + chat.take + (faceError ? 1 : 0)}
          onPress={kater.noch}
        />
        <StageColumn gap={space[8]} style={desktop && styles.deskColumn}>
          <Button label="Hallo sagen" icon="hallo" onPress={kater.hallo} />
          {/* Im Gespräch erzählt die KI (Maria Arkadieff, 2026-12-23), sonst kommt ein Spruch aus der Datei */}
          {talking ? (
            <Button label="Erzähl mir was" variant="secondary" onPress={chat.waiting || face.looking ? noop : tell} />
          ) : (
            <Button label="Noch ein Spruch" variant="secondary" onPress={kater.noch} />
          )}
        </StageColumn>
        {talking ? (
          // Über der Eingabe der bisherige Verlauf; der laufende Wechsel steht nicht darin, seine Antwort zeigt die
          // Blase über dem Kater (Maria Arkadieff, 2026-12-22 und 2026-12-23, earlierLines in data/katerKi.ts)
          <View>
            <KaterLines lines={earlier} />
            {/* Die Kamera rechts wie eine eigene Nachricht, solange sie läuft */}
            {face.camera}
            <View style={earlier.length ? styles.composer : undefined}>
              <KaterComposer modus="gespraech" onCamera={faceOn ? face.start : undefined} cameraOn={face.looking} />
            </View>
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
  fill: { flex: 1 },
  // Am Desktop so breit wie die Einstellungsseiten, damit Gespräch und Eingabe Platz haben (2026-12-23); die
  // Knopf-Säule der Bühne (320) wäre für einen Chat zu schmal
  deskColumn: { maxWidth: DESKTOP_MENU_WIDTH },
  // Abstand Verlauf zur Eingabe wie im Helfer (katerChat.tsx)
  composer: { marginTop: CHAT_GAP_CHANGE },
}));
