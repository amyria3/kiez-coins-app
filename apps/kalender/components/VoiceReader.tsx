import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { getLocales } from 'expo-localization';

import { languages, localeTag, t } from '@kiezcoins/sprache/texts';
import { ChatReply, Notice, CHAT_GAP_CHANGE, CHAT_GAP_SAME } from '@kiezcoins/ui/components/Content';
import { Text } from '@kiezcoins/ui/components/T';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

import { Cancelled, cancelEnable, enableSpeech, MODEL_SIZE, speechOn } from '../lib/speech';
import { transcribeVoice } from '../lib/transcribeVoice';
import { appleSpeechReady, transcribeApple } from '../lib/voiceApple';
import { decodeVoice, voiceSupported } from '../lib/voiceDecode';
import { MAX_VOICE_SECONDS } from '../lib/voiceMessage';

/**
 * Satz vor dem Laden des Sprachmodells, wenn jemand eine Sprachnachricht teilt. Nach Marias Wortlaut für das Sprechen
 * (2026-12-29); die Aufnahme bleibt auf dem Gerät (Wort „Aufnahme“: Maria, 2026-12-30). Erst der aufgeschriebene Text kann später, mit Vorschau, an Claude gehen.
 */
const ASK =
  Platform.OS === 'web'
    ? 'Um Sprachnachrichten aufzuschreiben, muss der Kalender das Sprachmodell herunterladen ({size}, am besten im WLAN). Die Aufnahme bleibt im Browser auf Deinem Gerät und wird nicht weitergesendet.'
    : 'Um Sprachnachrichten aufzuschreiben, muss der Kalender das Sprachmodell herunterladen ({size}, am besten im WLAN). Die Aufnahme bleibt in der App auf Deinem Telefon und wird nicht weitergesendet.';

type Step =
  | { step: 'start' }
  | { step: 'language' }
  // `load`: Anteil der Sprachdateien von Apple, solange sie beim ersten Mal laden
  | { step: 'apple'; language: string; load?: number }
  // `appleFailed`: Sprache, in der Apple eben nicht aufschreiben konnte
  | { step: 'ask'; appleFailed?: string }
  | { step: 'download'; share: number }
  | { step: 'reading'; share: number; long: boolean }
  | { step: 'failed'; why: 'old' | 'unreadable' | 'empty' };

/**
 * Sprachnachricht aus WhatsApp, Telegram oder Signal → Text, ganz auf dem Gerät (Maria Arkadieff, 2026-12-30: „auch für
 * Voice-Nachrichten“, 0 €, höchstens 5 Minuten). Den Text liest „Aus einer Nachricht“ dann wie eine Textnachricht.
 * `source`: Pfad aus dem Teilen-Menü (iPhone) oder die gewählte Datei (Browser).
 */
export function VoiceReader({ source, onText, onCancel }: { source: string | Blob; onText: (text: string) => void; onCancel: () => void }) {
  const [view, setView] = useState<Step>({ step: 'start' });
  const signal = useRef({ cancelled: false });
  // Bisher aufgeschrieben: erscheint Stück für Stück, gelesen wird erst der ganze Text (sonst entstünde ein halber Termin)
  const [soFar, setSoFar] = useState('');

  // Der umgewandelte Ton, einmal je Sprachnachricht
  const sound = useRef<{ audio: Float32Array; long: boolean } | null>(null);

  const decode = async (): Promise<boolean> => {
    if (sound.current) return true;
    try {
      const audio = await decodeVoice(source);
      const long = audio.length > MAX_VOICE_SECONDS * 16000;
      sound.current = { audio: long ? audio.subarray(0, MAX_VOICE_SECONDS * 16000) : audio, long };
      return true;
    } catch {
      setView({ step: 'failed', why: 'unreadable' });
      return false;
    }
  };

  const done = (text: string) => {
    if (signal.current.cancelled) return;
    if (!text.trim()) return setView({ step: 'failed', why: 'empty' });
    onText(text);
  };

  /** Unser Sprachmodell (Whisper): erkennt die Sprache selbst, braucht beim ersten Mal den großen Download */
  const run = async () => {
    if (!(await decode()) || !sound.current) return;
    const { audio, long } = sound.current;
    setSoFar('');
    setView({ step: 'reading', share: 0, long });
    try {
      done(await transcribeVoice(audio, (share) => setView({ step: 'reading', share, long }), signal.current, setSoFar));
    } catch {
      if (!signal.current.cancelled) setView({ step: 'failed', why: 'unreadable' });
    }
  };

  const withOurModel = async (appleFailed?: string) => {
    if (await speechOn()) return run();
    setView({ step: 'ask', appleFailed });
  };

  /**
   * Apples Spracherkennung auf dem Gerät in der gewählten Sprache (Maria Arkadieff, 2026-12-30: „von Fall zu Fall
   * entscheiden“). Kann Apple die Sprache nicht oder laden die Dateien nicht, schreibt unser Sprachmodell auf.
   */
  // Jeder Start zählt hoch: Wählt jemand währenddessen eine andere Sprache, zählt das alte Ergebnis nicht mehr
  const round = useRef(0);
  const withApple = async (language: string) => {
    if (!sound.current) return;
    const mine = ++round.current;
    setSoFar('');
    setView({ step: 'apple', language });
    const text = await transcribeApple(
      sound.current.audio,
      language,
      (part) => mine === round.current && setSoFar(part),
      // Beim ersten Mal laden Apples Sprachdateien: Fortschritt zeigen, sonst sähe es aus, als hinge die App
      (share) => mine === round.current && setView({ step: 'apple', language, load: share < 1 ? share : undefined }),
    );
    if (signal.current.cancelled || mine !== round.current) return;
    // Auch dann bleibt „Andere Sprache“ wählbar (Koordinator, 2026-12-30)
    if (text === null) return withOurModel(language);
    done(text);
  };

  useEffect(() => {
    const live = signal.current;
    void (async () => {
      if (!voiceSupported) return setView({ step: 'failed', why: 'old' });
      if (!(await decode())) return;
      // Mit Apple gleich in der Sprache des Telefons, ändern lässt sie sich währenddessen (Maria Arkadieff,
      // 2026-12-30: „vorausgewählt werden sollte die Sprache des Telefons - wenn ich sie umstellen muss dann … kann
      // ich das“); ohne Apple gleich unser Sprachmodell
      if (await appleSpeechReady()) return withApple(phoneLanguage());
      await withOurModel();
    })();
    return () => {
      live.cancelled = true;
    };
    // Einmal je Sprachnachricht
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  const enable = async () => {
    setView({ step: 'download', share: 0 });
    try {
      await enableSpeech((share) => setView({ step: 'download', share }));
      await run();
    } catch (error) {
      if (error instanceof Cancelled) return setView({ step: 'ask' });
      setView({ step: 'failed', why: 'unreadable' });
    }
  };

  const cancel = () => {
    signal.current.cancelled = true;
    if (view.step === 'download') void cancelEnable();
    onCancel();
  };

  if (view.step === 'start') return null;
  const percent = 'share' in view ? Math.round(view.share * 100) : view.step === 'apple' && view.load !== undefined ? Math.round(view.load * 100) : 0;
  return (
    <View style={styles.chat}>
      {view.step === 'language' ? (
        <Notice message={t('In welcher Sprache ist die Sprachnachricht?')} />
      ) : view.step === 'apple' ? (
        <>
          {sound.current?.long ? <Notice message={t('Die Sprachnachricht ist länger als 5 Minuten. Das System schreibt die ersten 5 Minuten auf.')} /> : null}
          {view.load !== undefined ? (
            <Notice message={t('Dein iPhone lädt Sprachdateien von Apple … {percent} %', { percent })}>
              <Bar percent={percent} />
            </Notice>
          ) : (
            <Notice message={t('Das System schreibt die Sprachnachricht auf {language} auf …', { language: languageName(view.language) })} />
          )}
        </>
      ) : view.step === 'ask' ? (
        <>
          {view.appleFailed ? (
            <Notice message={t('Apples Spracherkennung kann die Sprachnachricht auf {language} nicht aufschreiben.', { language: languageName(view.appleFailed) })} />
          ) : null}
          <Notice message={t(ASK, { size: MODEL_SIZE })} />
        </>
      ) : view.step === 'download' ? (
        <Notice message={t('Die App lädt das Sprachmodell … {percent} %', { percent })}>
          <Bar percent={percent} />
        </Notice>
      ) : view.step === 'reading' ? (
        <>
          {view.long ? <Notice message={t('Die Sprachnachricht ist länger als 5 Minuten. Das System schreibt die ersten 5 Minuten auf.')} /> : null}
          <Notice message={t('Das System schreibt die Sprachnachricht auf … {percent} %', { percent })}>
            <Bar percent={percent} />
          </Notice>
        </>
      ) : (
        <Notice
          message={
            view.why === 'old'
              ? Platform.OS === 'web'
                ? t('Dieser Browser kann keine Sprachnachrichten aufschreiben. Dafür braucht es WebGPU, zum Beispiel in Chrome.')
                : t('Diese Version des Kalenders kann noch keine Sprachnachrichten aufschreiben.')
              : view.why === 'empty'
                ? t('Das System hat in dieser Sprachnachricht keine Worte erkannt.')
                : t('Das System konnte diese Sprachnachricht nicht lesen.')
          }
        />
      )}
      {(view.step === 'reading' || view.step === 'apple') && soFar ? (
        <View style={styles.heard}>
          <Text style={styles.label}>{t('Sprachnachricht, aufgeschrieben')}</Text>
          <Text style={styles.message}>{soFar} …</Text>
        </View>
      ) : null}
      <View style={styles.reply}>
        {view.step === 'apple' || (view.step === 'ask' && view.appleFailed) ? (
          <ChatReply
            label="Andere Sprache"
            sent={false}
            onPress={() => {
              round.current++;
              setView({ step: 'language' });
            }}
          />
        ) : null}
        {view.step === 'language'
          ? languages.map((l) => (
              // Sprachnamen in ihrer eigenen Sprache, wie bei der Wahl der App-Sprache
              <ChatReply key={l.code} label={l.name} sent={false} onPress={() => void withApple(l.code)} />
            ))
          : null}
        {view.step === 'language' ? <ChatReply label="Weiß ich nicht" sent={false} onPress={() => void withOurModel()} /> : null}
        {view.step === 'ask' ? <ChatReply label="Sprachmodell laden" sent={false} onPress={() => void enable()} /> : null}
        <ChatReply label={view.step === 'failed' ? 'Zurück' : 'Abbrechen'} sent={false} onPress={cancel} />
      </View>
    </View>
  );
}

/** Erste Sprache des Telefons, auch wenn die App sie nicht kann (Apple kann z. B. Polnisch) */
function phoneLanguage(): string {
  try {
    return getLocales()[0]?.languageCode ?? 'de';
  } catch {
    return 'de';
  }
}

/** Name der Sprache in der App-Sprache, im Satz „auf Deutsch“ */
function languageName(code: string): string {
  try {
    const name = new Intl.DisplayNames([localeTag()], { type: 'language' }).of(code);
    if (name) return name;
  } catch {
    // Intl.DisplayNames fehlt: Name aus der Liste der App-Sprachen
  }
  return languages.find((l) => l.code === code)?.name ?? code;
}

function Bar({ percent }: { percent: number }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${percent}%` }]} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    chat: { gap: CHAT_GAP_SAME },
    reply: { gap: CHAT_GAP_SAME, marginTop: CHAT_GAP_CHANGE - CHAT_GAP_SAME },
    // Wie das Laden im Sprechen-Fenster (SpeechPanel)
    track: { height: 4, borderRadius: 2, backgroundColor: color.line.hairline, marginTop: space[8], overflow: 'hidden' },
    fill: { height: 4, backgroundColor: color.system.text },
    // Wie die Originalnachricht auf der Seite „Aus einer Nachricht“
    heard: { gap: space[4], marginVertical: space[24] - CHAT_GAP_SAME },
    label: { ...text.small, color: color.text.secondary },
    message: { ...text.body, color: color.text.primary },
  }),
);
