import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROW_TWO } from './DesktopNav';
import { KaterRing } from './icons/KaterRing';
import { CHAT_GAP_CHANGE, KaterCard } from './Content';
import { KaterStage } from './KaterStage';
import { KeyboardArea } from './Keyboard';
import { NavigationBar } from './NavigationBar';
import { pageHeadDeskTop } from './Screen';
import { StageColumn } from './Stage';
import { Text } from './T';
import { useKater } from './useKater';
import { KaterComposer, KaterLines } from './routine/katerChat';
import { faceErrorLine, useFaceLook, type FaceResult } from './routine/katerLook';
import { faceMessage } from '../data/faceExpression';
import { useFaceLookAvailable } from '../data/faceLook';
import { earlierLines, sendToKater, useKaterChat, useKaterOffline } from '../data/katerKi';
import { t } from '../data/texts';
import { useFeature } from '../data/unlock';
import { DESKTOP_MENU_WIDTH, useAppDimensions, useDesktop, usePageGutter } from '../theme/layout';
import { themed, color, space, text, groundStyle } from '../theme/tokens';
import { useGoBack } from '../lib/goBack';

/** Platz für Navigationsleiste, Blase, Eingabezeile, Hinweis und Abstände, wenn man mit dem Kater spricht; seit dem
 *  2026-12-23 ohne die zwei Knöpfe unter dem Kater (zwei Zeilen zu 48 plus Abstände, 128 weniger) */
const TALK_ROOM = 432;
const STAGE_RATIO = 1696 / 1300;
const STAGE_MIN = 160;
/** Höhe der Navigationsleiste, mit der TALK_ROOM gerechnet ist; neben der Chatliste zählt stattdessen der Kopf */
const BAR_IN_ROOM = 52;
/** Begrüßung, bevor man ihm schreibt (Maria Arkadieff, 2026-12-23: „Psst. Sage mal Hallo.“ raus, „Moin! reicht“) */
const MOIN = { text: 'Moin!', aktion: 'winken' as const };
/** Wer über „Lust auf einen Plausch?“ aus dem „Moin! Wie geht’s?“ kommt, hat schon Hallo gesagt (Maria Arkadieff, 2026-12-22) */
const AFTER_MOIN = { text: 'Schön, dass Du mitgekommen bist. Miau!', aktion: 'winken' as const };

/**
 * Gespräch mit dem Kater: dem Kater Hallo sagen. Er fegt, winkt, schiebt die Brille runter und klopft Sprüche.
 * Darunter spricht man mit ihm (Maria Arkadieff, 2026-12-22: „Ich will eigentlich, dass man mit ihm sprechen kann“):
 * Seine Antwort steht in der Sprechblase, dazu macht er die Bewegung, die die KI gewählt hat. „Hallo sagen“ holt
 * weiter Sprüche aus Marias Spruchdatei, ohne KI. „Erzähl mir was“ fragt im Gespräch die KI nach einer Tatsache aus
 * Anthropologie oder Kulturgeschichte; ohne Gespräch steht dort „Noch ein Spruch“ aus der Datei. Die Blase zeigt, was zuletzt kam.
 *
 * Steht als Seite `cat` (aus dem Menü und aus „Meine Struktur“) und in den Chats wie eine Unterhaltung (Maria Arkadieff,
 * 2026-12-23: „die Kommunikation mit der Katze, die jetzt im Menü versteckt ist, in die Chats bringen“). Am Handy
 * öffnet die Zeile in der Chatliste die Seite `cat`, am Desktop steht das Gespräch rechts neben der Liste (`embedded`):
 * ohne Zurück-Pfeil, Kopf mit rundem Kater und Namen auf der Höhe des Seitentitels wie jede Unterhaltung
 * (`ChatThreadView`). Verlauf, Regeln und Wissen sind dieselben, es ist dasselbe Gespräch (`useKaterChat('gespraech')`).
 */
/**
 * Gespräch als Verlauf (Maria Arkadieff, 2026-12-23: „Ich würde gern die Konversation als solche sehen“): Sobald
 * geschrieben ist, stehen alle Nachrichten untereinander wie in jedem Chat, seine Antwort auch, ohne Blase über ihm.
 * Entwurf, bis Maria gewählt hat: `klein` setzt den Kater klein über den Verlauf, `gross` lässt ihn groß stehen.
 */
type Verlauf = 'klein' | 'gross';
export const VERLAUF: Verlauf = 'klein';
/** Breite des kleinen Katers über dem Verlauf */
const STAGE_SMALL = 132;

export function KaterTalk({ embedded = false, von }: { embedded?: boolean; von?: string }) {
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const { width, height } = useAppDimensions();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  const talkChat = useKaterChat('gespraech');
  const talkOn = useFeature('kater_ki');
  const chat = talkChat;
  const talking = talkOn && !chat.unavailable;
  // Ohne Guthaben offline (Maria Arkadieff, 2026-12-23): blass, „Offline“ unter dem Namen. Er sagt nichts, keine Blase
  // („Nichts sagen, einfach nicht da sein“), die eigene Nachricht bleibt als „Ungelesen“ stehen
  const offline = useKaterOffline() && talking;
  // „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22): Die Kamera erkennt den Ausdruck auf dem Gerät, nur der geht als
  // Nachricht an das Gesprächsmodell, und der Kater rät, wie die Person wirkt. Kamerafehler sagt er selbst, ohne Modell.
  const faceOn = useFaceLookAvailable() && talking;
  const [faceError, setFaceError] = useState<string | null>(null);
  const onFace = useCallback((r: FaceResult) => {
    if ('expression' in r) sendToKater(faceMessage(r.expression), 'gespraech');
    else setFaceError(faceErrorLine(r.error));
  }, []);
  const face = useFaceLook(onFace);
  // Wer mit ihm spricht oder sich anschauen lässt, wird nicht von selbst unterbrochen: kein Spruch nach 12 Sekunden Ruhe
  // Neben der Chatliste steht der Kopf auf der Titelzeile und ist höher als die Leiste: gemessen, damit die Eingabe
  // auch dort ohne Scrollen auf den Bildschirm passt
  const [headHeight, setHeadHeight] = useState(BAR_IN_ROOM);
  const room = embedded ? TALK_ROOM - BAR_IN_ROOM + headHeight : TALK_ROOM;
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
  const history = talking && chat.lines.length > 0;
  const shown = useMemo(() => (history ? chat.lines : earlierLines(chat.lines)), [history, chat.lines]);
  const scroller = useRef<ScrollView>(null);
  const lastKater = [...chat.lines].reverse().find((l) => l.von === 'kater')?.text;
  // Ein Objekt je Inhalt: Die Bühne spielt ihre Bewegung neu, sobald sich `saying` ändert, nicht bei jedem Tastendruck
  const saying = useMemo(
    () =>
      offline
        ? null
        : faceError
        ? { text: faceError, aktion: 'brille' as const }
        : fromChat && (chat.waiting || face.looking)
          ? { text: '…', aktion: 'brille' as const }
          : fromChat && lastKater
            ? { text: lastKater, aktion: chat.aktion }
            : (kater.spruch ?? (von === 'moin' ? AFTER_MOIN : MOIN)),
    [offline, faceError, fromChat, chat.waiting, face.looking, lastKater, chat.aktion, kater.spruch, von],
  );
  // Im Gespräch passen Blase, Kater, Knöpfe und Eingabezeile auf einen Bildschirm: Der Kater wird dafür bei wenig
  // Höhe kleiner (Höhe der Figur ≈ 1,3 × Breite, TALK_ROOM ist der Platz für alles andere), nie kleiner als STAGE_MIN
  const stageFull = Math.min(width * 0.78, 340, talking ? Math.max(STAGE_MIN, (height - insets.top - insets.bottom - room) / STAGE_RATIO) : Infinity);
  const stageWidth = history && VERLAUF === 'klein' ? STAGE_SMALL : stageFull;
  return (
    <View style={[styles.screen, { paddingTop: embedded ? 0 : insets.top }]}>
      {embedded ? (
        <View style={styles.headerEmbedded} onLayout={(e) => setHeadHeight(e.nativeEvent.layout.height)}>
          <KaterRing size={36} offline={offline} />
          <View style={styles.nameBlock}>
            <Text noTranslate style={styles.name} numberOfLines={1}>
              Cat The Käptn
            </Text>
            {offline ? <Text style={styles.status}>{t('Offline')}</Text> : null}
          </View>
        </View>
      ) : (
        <NavigationBar title="Cat The Käptn" subtitle={offline ? t('Offline') : undefined} variant="back" onLeadingPress={goBack} />
      )}
      {/* Eingabe an den Kater: Die Seite rückt über die Tastatur wie alle Seiten mit Eingabefeld (Keyboard.tsx) */}
      <KeyboardArea style={styles.fill}>
      <ScrollView
        ref={scroller}
        onContentSizeChange={() => (history ? scroller.current?.scrollToEnd({ animated: false }) : undefined)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, history && styles.contentHistory, { paddingHorizontal: gutter, paddingBottom: insets.bottom + space[24] }]}>
        <StageColumn gap={space[24]} style={desktop && styles.deskColumn}>
        <KaterStage
          width={stageWidth}
          saying={saying}
          withoutBubble={offline || history}
          take={kater.take + chat.take + (faceError ? 1 : 0)}
          onPress={kater.noch}
        />
        {/* Keine Knöpfe unter dem Kater (Maria Arkadieff, 2026-12-23: „Beide Knöpfe“ löschen): ein Tipp auf den Kater
            holt den nächsten Spruch, im Gespräch schreibt man ihm */}
        {talking ? (
          // Über der Eingabe der bisherige Verlauf; der laufende Wechsel steht nicht darin, seine Antwort zeigt die
          // Blase über dem Kater (Maria Arkadieff, 2026-12-22 und 2026-12-23, earlierLines in data/katerKi.ts)
          <View>
            <KaterLines lines={shown} />
            {history && chat.waiting ? (
              <View style={styles.waiting}>
                <KaterCard>…</KaterCard>
              </View>
            ) : null}
            {/* Die Kamera rechts wie eine eigene Nachricht, solange sie läuft */}
            {face.camera}
            <View style={shown.length ? styles.composer : undefined}>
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
  // Mit Verlauf beginnt die Seite oben und rollt ans Ende wie jeder Chat
  contentHistory: { justifyContent: 'flex-end' },
  waiting: { marginTop: CHAT_GAP_CHANGE },
  // Am Desktop neben der Chatliste: Kopf wie in jeder Unterhaltung (ChatThreadView, `headerEmbedded`), runder Kater 36
  // mittig auf der Zeile des Seitentitels links
  headerEmbedded: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    paddingHorizontal: space[16],
    paddingTop: ROW_TWO + pageHeadDeskTop(text.pageTitleLong) + (text.pageTitleLong.lineHeight - 36) / 2,
    paddingBottom: space[16],
  },
  name: { ...text.cardTitleCompact, color: color.text.primary, flexShrink: 1 },
  nameBlock: { flexShrink: 1 },
  status: { ...text.caption, color: color.text.secondary },
  // Am Desktop so breit wie die Einstellungsseiten, damit Gespräch und Eingabe Platz haben (2026-12-23); die
  // Knopf-Säule der Bühne (320) wäre für einen Chat zu schmal
  deskColumn: { maxWidth: DESKTOP_MENU_WIDTH },
  // Abstand Verlauf zur Eingabe wie im Helfer (katerChat.tsx)
  composer: { marginTop: CHAT_GAP_CHANGE },
}));
