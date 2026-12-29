import { useMemo, useRef } from 'react';
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { t } from '@kiezcoins/sprache/texts';
import { toMono } from './speechAudio';

/** Mikrofon für „Sprechen“: liefert rohe Stücke (Float32, mono) mit ihrer Abtastrate. Im Browser: microphone.web.ts. */
export type Microphone = { start(): Promise<void>; stop(): void; stats(): MicrophoneStats };

/** Was das Mikrofon seit dem letzten Start geliefert hat; steht nach einem Fehlschlag unter der Meldung */
export type MicrophoneStats = { pieces: number; bytes: number; kind: string; running: boolean };

/** Fehler, wenn das Mikrofon nicht erlaubt ist; der Text erklärt, wo man es erlaubt */
export class MicrophoneDenied extends Error {}

export function useMicrophone(onBuffer: (data: Float32Array, rate: number, channels: number) => void): Microphone {
  const counted = useRef({ pieces: 0, bytes: 0, kind: '–' });
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    // Liefert das iPhone mehr als einen Kanal (etwa während eines Anrufs), liegen die Werte abwechselnd [L, R, L, R …].
    // Unverändert weitergereicht klang das für Whisper wie Rauschen; deshalb hier zu mono mitteln.
    onBuffer: (b) => {
      // Zählt jedes Stück, bevor etwas damit passiert: So zeigt ein Fehlschlag, ob überhaupt Ton ankam
      const c = counted.current;
      c.pieces++;
      c.bytes += b.data?.byteLength ?? 0;
      if (c.pieces === 1) c.kind = Object.prototype.toString.call(b.data).slice(8, -1);
      onBuffer(toMono(new Float32Array(b.data), b.channels), b.sampleRate, b.channels);
    },
  });
  return useMemo(
    () => ({
      async start() {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) throw new MicrophoneDenied(t('Das Mikrofon ist für den Kalender nicht erlaubt. Erlaube es in den Einstellungen des Handys.'));
        counted.current = { pieces: 0, bytes: 0, kind: '–' };
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await stream.start();
      },
      stop() {
        stream.stop();
      },
      stats() {
        return { ...counted.current, running: stream.isStreaming };
      },
    }),
    [stream],
  );
}
