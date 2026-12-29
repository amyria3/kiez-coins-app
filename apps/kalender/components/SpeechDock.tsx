import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useGlobalSearchParams } from 'expo-router';
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';

import { errorText } from '@kiezcoins/daten/lib/errors';
import { Cancelled, cancelEnable, enableSpeech, level, recognize, speechOn, to16kHz, warmUp } from '../lib/speech';
import { SPEECH_LEVEL, sentenceDone } from '../lib/speechAudio';
import { LEVEL_BARS, SpeechPanel, type SpeechView } from './SpeechPanel';

/**
 * Platz, den das kleine Fenster über „Neuer Termin“ braucht (Krabbe und Mikrofon samt Abstand). Die Liste darunter
 * bekommt ihn unten dazu, damit der letzte Eintrag nie dauerhaft verdeckt ist.
 */
export const SPEECH_DOCK_ROOM = 56;

/** So oft werden während des Zuhörens die bisher gesagten Wörter erkannt, damit sie im Fenster mitlaufen */
const LIVE_EVERY_MS = 2000;
/** Ein Strich des Pegels */
const LEVEL_STEP_MS = 100;

/**
 * Sprechen im Kalender (Testfassung, Maria Arkadieff, 2026-12-29): das schwebende Fenster über dem Tag samt Zuhören und
 * Erkennen auf dem Handy. In Ruhe nur Krabbe und Mikrofon; Antippen hört sofort zu oder fragt beim ersten Mal, ob die
 * Sprache eingeschaltet werden soll (der günstige Moment, nie ein Hinweis von selbst). Der Link
 * `kiezcoinscalendar://sprechen` (Siri, Aktionstaste) öffnet den Tag mit `?sprechen=1` und startet ebenso.
 *
 * Termine ändert diese Fassung noch nicht: Dafür fehlt das Deuten des Satzes (welcher Termin, was ändert sich).
 */
/**
 * `hidden`: Solange die Krabbe etwas anderes fragt (z. B. nach Mitteilungen), steht sie nicht zweimal auf dem Bildschirm.
 * Ein laufendes Gespräch bleibt stehen, nur der Ruhezustand weicht.
 */
export function SpeechDock({ bottom, hidden = false }: { bottom: number; hidden?: boolean }) {
  const [view, setView] = useState<SpeechView>({ step: 'rest' });
  const chunks = useRef<Float32Array[]>([]);
  const rate = useRef(16000);
  const times = useRef<{ started: number; spoke: number | null; loud: number | null }>({ started: 0, spoke: null, loud: null });
  const levels = useRef<number[]>([]);
  const peak = useRef(0);
  // Whisper erkennt immer nur einen Satz zugleich: jede Erkennung wartet auf die davor
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const live = useRef('');
  const listening = useRef(false);

  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: (b) => {
      const s = new Float32Array(b.data);
      chunks.current.push(s);
      rate.current = b.sampleRate;
      const l = level(s);
      peak.current = Math.max(peak.current, l);
      if (l >= SPEECH_LEVEL) {
        const now = Date.now();
        times.current.spoke ??= now;
        times.current.loud = now;
      }
    },
  });

  const inTurn = <T,>(job: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(job, job);
    queue.current = next.catch(() => undefined);
    return next;
  };

  const finish = useCallback(async () => {
    if (!listening.current) return;
    listening.current = false;
    stream.stop();
    setView({ step: 'arriving', said: live.current });
    try {
      const audio = to16kHz(chunks.current, rate.current);
      chunks.current = [];
      const heard = await inTurn(() => recognize(audio));
      const said = heard.text.trim();
      if (!said) return setView({ step: 'unclear', said: '', why: 'Ich habe nichts gehört. Sprich ruhig etwas lauter.' });
      setView({ step: 'working', said });
      // Testfassung: noch kein Deuten, nur zeigen, was angekommen ist
      setTimeout(() => setView({ step: 'done', said, result: 'Verstanden. In dieser Testfassung ändern sich Termine noch nicht.' }), 600);
    } catch (error) {
      setView({ step: 'unclear', said: live.current, why: errorText(error) });
    }
  }, [stream]);

  const listen = useCallback(async () => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setView({ step: 'unclear', said: '', why: 'Das Mikrofon ist für den Kalender nicht erlaubt. Erlaube es in den Einstellungen des Handys.' });
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      chunks.current = [];
      levels.current = [];
      live.current = '';
      times.current = { started: Date.now(), spoke: null, loud: null };
      await stream.start();
      listening.current = true;
      setView({ step: 'listening', said: '', levels: [] });
      // Modell laden, während jemand spricht, damit das Erkennen gleich beginnt
      warmUp().catch(() => {});
    } catch (error) {
      setView({ step: 'unclear', said: '', why: errorText(error) });
    }
  }, [stream]);

  // Während des Zuhörens: Pegel je Zehntelsekunde, Satzende nach kurzer Stille, Wörter alle zwei Sekunden
  useEffect(() => {
    if (view.step !== 'listening') return;
    const tick = setInterval(() => {
      levels.current = [...levels.current, peak.current].slice(-LEVEL_BARS);
      peak.current = 0;
      const { started, spoke, loud } = times.current;
      if (sentenceDone(spoke, loud, started, Date.now())) {
        clearInterval(tick);
        clearInterval(words);
        finish();
        return;
      }
      setView((v) => (v.step === 'listening' ? { ...v, levels: levels.current } : v));
    }, LEVEL_STEP_MS);
    let busy = false;
    const words = setInterval(() => {
      if (busy || !times.current.spoke) return;
      busy = true;
      const audio = to16kHz(chunks.current, rate.current);
      inTurn(() => recognize(audio))
        .then((heard) => {
          if (!listening.current) return;
          live.current = heard.text.trim();
          setView((v) => (v.step === 'listening' ? { ...v, said: live.current } : v));
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false;
        });
    }, LIVE_EVERY_MS);
    return () => {
      clearInterval(tick);
      clearInterval(words);
    };
    // Nur beim Wechsel in den Zustand „hört zu“
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.step === 'listening', finish]);

  const start = useCallback(() => {
    speechOn().then((on) => (on ? listen() : setView({ step: 'ask' })));
  }, [listen]);

  // Einstieg über den Link `kiezcoinscalendar://sprechen` (Siri, Aktionstaste): Tag mit `?sprechen=1`
  const { sprechen } = useGlobalSearchParams<{ sprechen?: string }>();
  useEffect(() => {
    if (!sprechen) return;
    router.setParams({ sprechen: undefined });
    start();
  }, [sprechen, start]);

  useEffect(
    () => () => {
      listening.current = false;
      stream.stop();
      cancelEnable();
    },
    // Nur beim Verlassen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const close = () => {
    listening.current = false;
    stream.stop();
    setView({ step: 'rest' });
  };

  const enable = async () => {
    setView({ step: 'download', share: 0 });
    try {
      await enableSpeech((share) => setView({ step: 'download', share }));
      await listen();
    } catch (error) {
      if (error instanceof Cancelled) return setView({ step: 'ask' });
      setView({ step: 'unclear', said: '', why: errorText(error) });
    }
  };

  if (hidden && view.step === 'rest') return null;
  return (
    <SpeechPanel
      view={view}
      bottom={bottom}
      onStart={start}
      onEnable={enable}
      onCancel={() => {
        cancelEnable();
        setView({ step: 'ask' });
      }}
      onAgain={listen}
      onFinish={finish}
      onClose={close}
    />
  );
}
