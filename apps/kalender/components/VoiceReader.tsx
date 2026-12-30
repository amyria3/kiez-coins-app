import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { ChatReply, Notice, CHAT_GAP_CHANGE, CHAT_GAP_SAME } from '@kiezcoins/ui/components/Content';
import { Text } from '@kiezcoins/ui/components/T';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

import { Cancelled, cancelEnable, enableSpeech, MODEL_SIZE, speechOn } from '../lib/speech';
import { transcribeVoice } from '../lib/transcribeVoice';
import { decodeVoice, voiceSupported } from '../lib/voiceDecode';
import { MAX_VOICE_SECONDS } from '../lib/voiceMessage';

/**
 * Satz vor dem Laden des Sprachmodells, wenn jemand eine Sprachnachricht teilt. Nach Marias Wortlaut für das Sprechen
 * (2026-12-29); die Aufnahme bleibt auf dem Gerät (Wort „Aufnahme“: Maria, 2026-12-30). Erst der aufgeschriebene Text kann später, mit Vorschau, an Claude gehen.
 */
const ASK =
  Platform.OS === 'web'
    ? 'Um Sprachnachrichten aufzuschreiben, muss der Kalender das Sprachmodell runterladen ({size}, am besten im WLAN). Die Aufnahme bleibt im Browser auf Deinem Gerät und wird nicht weitergesendet.'
    : 'Um Sprachnachrichten aufzuschreiben, muss der Kalender das Sprachmodell runterladen ({size}, am besten im WLAN). Die Aufnahme bleibt in der App auf Deinem Telefon und wird nicht weitergesendet.';

type Step =
  | { step: 'start' }
  | { step: 'ask' }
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

  const run = async () => {
    if (!voiceSupported) return setView({ step: 'failed', why: 'old' });
    let audio: Float32Array;
    try {
      audio = await decodeVoice(source);
    } catch {
      return setView({ step: 'failed', why: 'unreadable' });
    }
    const long = audio.length > MAX_VOICE_SECONDS * 16000;
    if (long) audio = audio.subarray(0, MAX_VOICE_SECONDS * 16000);
    setView({ step: 'reading', share: 0, long });
    try {
      const text = await transcribeVoice(audio, (share) => setView({ step: 'reading', share, long }), signal.current, setSoFar);
      if (signal.current.cancelled) return;
      if (!text.trim()) return setView({ step: 'failed', why: 'empty' });
      onText(text);
    } catch {
      if (!signal.current.cancelled) setView({ step: 'failed', why: 'unreadable' });
    }
  };

  useEffect(() => {
    const live = signal.current;
    void (async () => {
      if (!voiceSupported) return setView({ step: 'failed', why: 'old' });
      if (await speechOn()) return run();
      setView({ step: 'ask' });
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
  const percent = 'share' in view ? Math.round(view.share * 100) : 0;
  return (
    <View style={styles.chat}>
      {view.step === 'ask' ? (
        <Notice message={t(ASK, { size: MODEL_SIZE })} />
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
      {view.step === 'reading' && soFar ? (
        <View style={styles.heard}>
          <Text style={styles.label}>{t('Sprachnachricht, aufgeschrieben')}</Text>
          <Text style={styles.message}>{soFar} …</Text>
        </View>
      ) : null}
      <View style={styles.reply}>
        {view.step === 'ask' ? <ChatReply label="Sprachmodell laden" sent={false} onPress={() => void enable()} /> : null}
        <ChatReply label={view.step === 'failed' ? 'Zurück' : 'Abbrechen'} sent={false} onPress={cancel} />
      </View>
    </View>
  );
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
