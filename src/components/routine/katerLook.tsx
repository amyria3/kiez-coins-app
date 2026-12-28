import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { faceExpression, type FaceExpression, type FacePageMessage } from '../../data/faceExpression';
import { useFaceLookUsed } from '../../data/faceLook';
import { faceGuessLine } from '../../data/kater';
import { FACE_LOOK_LOCAL_TEXT } from '../../data/privacy';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, radius, stroke } from '@kiezcoins/ui/theme/tokens';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, QuestionHint } from '@kiezcoins/ui/components/Content';
import { FaceCamera } from '../FaceCamera';

/**
 * „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22): Die Frontkamera läuft etwa zwei Sekunden in einem runden Ausschnitt,
 * das Gerät erkennt den sichtbaren Ausdruck. Vom Bild bleibt nichts: Die Messseite schickt nur Zahlen, hier wird daraus
 * ein Ausdruck. Auf der Seite „Auf eine Frotzerei“ geht er an das Gesprächsmodell (cat.tsx), im Onboarding rät der
 * Kater ohne Modell (`useKaterLook`).
 */
export const FACE_LOOK_LABEL = 'Gesicht zeigen';
/** Durchmesser des Kameraausschnitts: gut sichtbar, ohne die Seite zu verdrängen */
const CAMERA_SIZE = 132;

export type FaceResult = { expression: FaceExpression } | { error: 'erlaubnis' | 'kamera' | 'laden' };

const ERROR_LINE: Record<'erlaubnis' | 'kamera' | 'laden', string> = {
  erlaubnis: 'Ohne Kamera sehe ich nichts. Du kannst sie in den Einstellungen Deines Handys erlauben.',
  kamera: 'Ich finde keine Kamera an diesem Gerät.',
  laden: 'Da ist bei uns etwas schiefgegangen, ich sehe gerade nichts. Wir kümmern uns darum.',
};
export const faceErrorLine = (e: 'erlaubnis' | 'kamera' | 'laden') => t(ERROR_LINE[e]);

/** Kamera an, bis der Ausdruck da ist. `camera` ist der runde Ausschnitt, solange sie läuft, sonst null. */
export function useFaceLook(onResult: (r: FaceResult) => void): { looking: boolean; start: () => void; camera: ReactNode } {
  const [looking, setLooking] = useState(false);
  const [, markUsed] = useFaceLookUsed();
  const finished = useRef(false);
  const onMessage = useCallback(
    (m: FacePageMessage) => {
      if (m.kiezGesicht === 'kamera' || finished.current) return;
      finished.current = true;
      markUsed();
      setLooking(false);
      onResult(m.kiezGesicht === 'fertig' ? { expression: faceExpression(m.messung) } : { error: m.grund });
    },
    [markUsed, onResult],
  );
  const start = () => {
    finished.current = false;
    setLooking(true);
  };
  const camera = looking ? (
    <View style={styles.camera} accessibilityLabel={t('Kamera, der Kater schaut Dich an')}>
      <FaceCamera onMessage={onMessage} />
    </View>
  ) : null;
  return { looking, start, camera };
}

/**
 * Hallo im Onboarding wie ein Chat: „Gesicht zeigen“ als Antwort zum Antippen, danach rechts gesendet, darunter die
 * Kamera, links der Kater mit „…“ und dann seiner Frage „Du wirkst auf mich ein wenig … . Liege ich richtig oder
 * falsch?“ (Maria, 2026-12-22), ohne Modell geraten (`faceGuessLine`).
 */
export function useKaterLook(): { step: 'bereit' | 'kamera' | 'fertig'; start: () => void; view: ReactNode; hint: ReactNode } {
  const [line, setLine] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [used] = useFaceLookUsed();
  const onResult = useCallback((r: FaceResult) => {
    setLine('expression' in r ? faceGuessLine(r.expression) : faceErrorLine(r.error));
  }, []);
  const look = useFaceLook(onResult);
  const step = !started ? 'bereit' : look.looking || !line ? 'kamera' : 'fertig';
  const start = () => {
    setLine(null);
    setStarted(true);
    look.start();
  };
  const view: ReactNode = !started ? null : (
    <>
      <View key="gesendet" style={styles.change}>
        <ChatReply label={FACE_LOOK_LABEL} sent onPress={noop} />
      </View>
      {look.camera ? (
        <View key="kamera" style={styles.same}>
          {look.camera}
        </View>
      ) : null}
      <View key="kater" style={styles.change}>
        <KaterCard>{line ?? '…'}</KaterCard>
      </View>
    </>
  );
  const hint =
    used === false ? (
      <View style={styles.hint}>
        <QuestionHint question="Was passiert mit meinem Gesicht?" answer={FACE_LOOK_LOCAL_TEXT} />
      </View>
    ) : null;
  return { step, start, view, hint };
}

const noop = () => {};

const styles = themed(() => StyleSheet.create({
  change: { marginTop: CHAT_GAP_CHANGE },
  same: { marginTop: CHAT_GAP_SAME },
  hint: { marginTop: CHAT_GAP_SAME },
  // Rechts wie eine eigene Nachricht; rund wie der Kater-Avatar, mit derselben Linie wie die Blasen
  camera: {
    alignSelf: 'flex-end',
    width: CAMERA_SIZE,
    height: CAMERA_SIZE,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: stroke.primary,
    borderColor: color.text.primary,
    backgroundColor: color.bg.screen,
  },
}));
