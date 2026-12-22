import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { faceExpression, type FacePageMessage } from '../../data/faceExpression';
import { setFaceLooking, useFaceLookUsed } from '../../data/faceLook';
import { faceSaying } from '../../data/kater';
import { FACE_LOOK_TEXT } from '../../data/privacy';
import { t } from '../../data/texts';
import { themed, color, radius, stroke } from '../../theme/tokens';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, QuestionHint } from '../Content';
import { FaceCamera } from '../FaceCamera';

/**
 * Stimmungsknopf „Schau mich an“ (Maria Arkadieff, 2026-12-22: „Kamera an, Erkennung läuft auf dem Gerät, nichts wird
 * gespeichert, der Kater antwortet mit einem Satz und rät kein Gefühl“). Wie eine Antwort im Chat:
 * 1. „Schau mich an“ steht unter den Antworten zum Antippen.
 * 2. Getippt: Rechts steht „Schau mich an“ als gesendete Antwort, darunter der runde Ausschnitt der Frontkamera,
 *    links der Kater mit „…“, bis die Messung fertig ist (etwa zwei Sekunden, beim ersten Mal lädt das Modell).
 * 3. Danach ist die Kamera aus und ihr Ausschnitt weg, der Kater sagt seinen Satz.
 * Vom Bild bleibt nichts: Die Messseite schickt nur Zahlen, hier wird daraus ein Ausdruck und ein Satz.
 */
export const FACE_LOOK_LABEL = 'Schau mich an';
/** Durchmesser des Kameraausschnitts: so breit wie zwei Zeilen Antworten hoch, gut sichtbar, ohne die Frage zu verdrängen */
const CAMERA_SIZE = 132;

type Phase = { step: 'bereit' } | { step: 'kamera' } | { step: 'fertig'; line: string };

const ERROR_LINE: Record<'erlaubnis' | 'kamera' | 'laden', string> = {
  erlaubnis: 'Ohne Kamera sehe ich nichts. Du kannst sie in den Einstellungen Deines Handys erlauben.',
  kamera: 'Ich finde keine Kamera an diesem Gerät.',
  laden: 'Da ist bei uns etwas schiefgegangen, ich sehe gerade nichts. Wir kümmern uns darum.',
};

/**
 * `start` für die Antwort „Schau mich an“, `view` für den Verlauf zwischen Frage und Antworten, `hint` für die
 * Erklärung unter den Antworten (bis zum ersten Mal), `step` für den Stand.
 */
export function useKaterLook(): { step: Phase['step']; start: () => void; view: ReactNode; hint: ReactNode } {
  const [phase, setPhase] = useState<Phase>({ step: 'bereit' });
  const [used, markUsed] = useFaceLookUsed();
  const finished = useRef(false);
  // Solange die Kamera läuft, klappt der Kater nicht weg; verschwindet er doch (Seite verlassen), ist sie aus
  useEffect(() => {
    setFaceLooking(phase.step === 'kamera');
    return () => setFaceLooking(false);
  }, [phase.step]);
  const onMessage = useCallback(
    (m: FacePageMessage) => {
      if (m.kiezGesicht === 'kamera' || finished.current) return;
      finished.current = true;
      markUsed();
      const line = m.kiezGesicht === 'fertig' ? faceSaying(faceExpression(m.messung)) : ERROR_LINE[m.grund];
      setPhase({ step: 'fertig', line: t(line) });
    },
    [markUsed],
  );
  const start = () => {
    finished.current = false;
    setPhase({ step: 'kamera' });
  };

  // „Schau mich an“ steht ab dem Tippen als gesendete Antwort da; darunter läuft die Kamera, bis der Kater spricht
  const view: ReactNode =
    phase.step === 'bereit' ? null : (
      <>
        <View key="gesendet" style={styles.change}>
          <ChatReply label={FACE_LOOK_LABEL} sent onPress={noop} />
        </View>
        {phase.step === 'kamera' ? (
          <View key="kamera" style={[styles.same, styles.camera]} accessibilityLabel={t('Kamera, der Kater schaut Dich an')}>
            <FaceCamera onMessage={onMessage} />
          </View>
        ) : null}
        <View key="kater" style={styles.change}>
          <KaterCard>{phase.step === 'fertig' ? phase.line : '…'}</KaterCard>
        </View>
      </>
    );
  const hint =
    used === false ? (
      <View style={styles.hint}>
        <QuestionHint question="Was passiert mit dem Bild?" answer={FACE_LOOK_TEXT} />
      </View>
    ) : null;
  return { step: phase.step, start, view, hint };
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
