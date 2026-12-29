import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';

import { useSession } from '@kiezcoins/daten/lib/session';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { localeTag } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Cancelled, MODEL_SIZE, cancelEnable, enableSpeech, level, recognize, speechOn, speechSupported, to16kHz, warmUp, type Heard } from '../lib/speech';
import { SPEECH_LEVEL, sentenceDone } from '../lib/speechAudio';

type Step = 'checking' | 'ask' | 'download' | 'listening' | 'thinking' | 'heard' | 'problem';

/**
 * Sprechen (Testfassung, Maria, 2026-12-29): Hierher führen alle Einstiege, der Knopf „Sprechen“ im Tag, Siri, die
 * Aktionstaste, das Kontrollzentrum und der Link `kiezcoinscalendar://sprechen`. Ist die Sprache eingeschaltet, hört die
 * Seite sofort zu, ohne weiteren Tipp, und hört von selbst auf, wenn der Satz zu Ende ist. Sie zeigt nur, was sie
 * verstanden hat; Termine ändert sie in dieser Fassung noch nicht.
 *
 * Ist die Sprache aus, ist dies der günstige Moment zum Einschalten: Die Person will gerade sprechen und tut nichts
 * anderes (Maria, 2026-12-29: nicht, „wenn ich grad in den Einstellungen meine Google-Kalender verknüpfe“). Kein
 * Overlay, kein Hinweis an anderer Stelle.
 */
export default function Sprechen() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  const [step, setStep] = useState<Step>('checking');
  const [share, setShare] = useState(0);
  const [heard, setHeard] = useState<Heard | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Ton sammeln, solange zugehört wird
  const chunks = useRef<Float32Array[]>([]);
  const rate = useRef(16000);
  const times = useRef<{ started: number; spoke: number | null; loud: number | null }>({ started: 0, spoke: null, loud: null });
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: (b) => {
      const s = new Float32Array(b.data);
      chunks.current.push(s);
      rate.current = b.sampleRate;
      if (level(s) >= SPEECH_LEVEL) {
        const now = Date.now();
        times.current.spoke ??= now;
        times.current.loud = now;
      }
    },
  });

  const finish = useCallback(async () => {
    stream.stop();
    setStep('thinking');
    try {
      const audio = to16kHz(chunks.current, rate.current);
      chunks.current = [];
      const result = await recognize(audio);
      setHeard(result);
      setStep('heard');
    } catch (error) {
      setProblem(errorText(error));
      setStep('problem');
    }
  }, [stream]);

  const listen = useCallback(async () => {
    setProblem(null);
    setHeard(null);
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setProblem('Das Mikrofon ist für den Kalender nicht erlaubt. Erlaube es in den Einstellungen des Handys.');
      setStep('problem');
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      chunks.current = [];
      times.current = { started: Date.now(), spoke: null, loud: null };
      await stream.start();
      setStep('listening');
      // Modell laden, während jemand spricht, damit das Verstehen danach gleich beginnt
      warmUp().catch(() => {});
    } catch (error) {
      setProblem(errorText(error));
      setStep('problem');
    }
  }, [stream]);

  // Ende des Satzes erkennen: kurze Stille nach dem ersten Wort
  useEffect(() => {
    if (step !== 'listening') return;
    const timer = setInterval(() => {
      const { started, spoke, loud } = times.current;
      if (sentenceDone(spoke, loud, started, Date.now())) {
        clearInterval(timer);
        finish();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [step, finish]);

  // Beim Öffnen: eingeschaltet → sofort zuhören, sonst fragen
  useEffect(() => {
    if (!speechSupported) return;
    speechOn().then((on) => (on ? listen() : setStep('ask')));
    return () => {
      stream.stop();
      cancelEnable();
    };
    // Nur beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enable = async () => {
    setStep('download');
    setShare(0);
    try {
      await enableSpeech(setShare);
      await listen();
    } catch (error) {
      if (error instanceof Cancelled) return setStep('ask');
      setProblem(errorText(error));
      setStep('problem');
    }
  };

  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;

  const actions =
    step === 'ask' ? (
      <>
        <Button label="Sprache einschalten" onPress={enable} />
        <Button label="Nicht jetzt" variant="ghost" onPress={goBack} />
      </>
    ) : step === 'download' ? (
      <Button
        label="Abbrechen"
        variant="secondary"
        onPress={() => {
          cancelEnable();
          setStep('ask');
        }}
      />
    ) : step === 'listening' ? (
      <Button label="Fertig" onPress={finish} />
    ) : step === 'heard' || step === 'problem' ? (
      <>
        <Button label="Noch einmal sprechen" onPress={listen} />
        <Button label="Fertig" variant="ghost" onPress={goBack} />
      </>
    ) : undefined;

  return (
    <SubScreen title="Sprechen" navigation="close" onLeadingPress={goBack} column={DESKTOP_MENU_WIDTH} actions={actions}>
      <View style={styles.body}>
        {!speechSupported ? (
          <Notice message="Sprechen gibt es bisher nur in der App auf dem Handy." />
        ) : step === 'ask' ? (
          <>
            <Text style={styles.lead}>Termine per Sprache ändern</Text>
            <Text style={styles.body1}>
              Sag einfach, was sich ändern soll, in Deiner Sprache. Dafür lädt der Kalender einmal ein Sprachmodell aufs Handy ({MODEL_SIZE}, am besten im WLAN).
            </Text>
            <Text style={styles.body1}>Was Du sagst, verlässt Dein Handy nicht.</Text>
          </>
        ) : step === 'download' ? (
          <>
            <Text style={styles.lead}>Sprachmodell wird geladen</Text>
            <Text noTranslate style={styles.body1}>
              {Math.floor(share * 100)} %
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(2, share * 100)}%` }]} />
            </View>
          </>
        ) : step === 'listening' ? (
          <>
            <Text style={styles.lead}>Ich höre zu</Text>
            <Text style={styles.body1}>Zum Beispiel: „Verschieb den Zahnarzt auf Donnerstag, 10 Uhr.“</Text>
          </>
        ) : step === 'thinking' ? (
          <Text style={styles.lead}>Einen Moment</Text>
        ) : step === 'heard' && heard ? (
          <>
            <Text style={styles.caption}>Verstanden{heard.language ? ` · ${languageName(heard.language)}` : ''}</Text>
            <Text noTranslate style={styles.quote}>
              {heard.text ? `„${heard.text}“` : '…'}
            </Text>
            <Notice message="Testfassung: Der Kalender zeigt nur, was er verstanden hat. Termine ändern sich noch nicht." />
          </>
        ) : step === 'problem' && problem ? (
          <Notice variant="warning" message={problem} />
        ) : null}
      </View>
    </SubScreen>
  );
}

/** „de“ → „Deutsch“, in der Sprache der App */
function languageName(code: string): string {
  try {
    return new Intl.DisplayNames([localeTag()], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

const styles = themed(() =>
  StyleSheet.create({
    body: { gap: space[16], paddingTop: space[16] },
    lead: { ...text.headline, color: color.text.primary },
    body1: { ...text.body, color: color.text.secondary },
    caption: { ...text.caption, color: color.text.secondary },
    quote: { ...text.bodyLarge, color: color.text.primary },
    track: { height: space[4], borderRadius: space[4], backgroundColor: color.line.hairline, overflow: 'hidden' },
    fill: { height: '100%', backgroundColor: color.text.primary },
  }),
);
