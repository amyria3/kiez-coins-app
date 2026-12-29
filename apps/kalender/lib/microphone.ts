import { useMemo } from 'react';
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { t } from '@kiezcoins/sprache/texts';
import { toMono } from './speechAudio';

/** Mikrofon für „Sprechen“: liefert rohe Stücke (Float32, mono) mit ihrer Abtastrate. Im Browser: microphone.web.ts. */
export type Microphone = { start(): Promise<void>; stop(): void };

/** Fehler, wenn das Mikrofon nicht erlaubt ist; der Text erklärt, wo man es erlaubt */
export class MicrophoneDenied extends Error {}

export function useMicrophone(onBuffer: (data: Float32Array, rate: number, channels: number) => void): Microphone {
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    // Liefert das iPhone mehr als einen Kanal (etwa während eines Anrufs), liegen die Werte abwechselnd [L, R, L, R …].
    // Unverändert weitergereicht klang das für Whisper wie Rauschen; deshalb hier zu mono mitteln.
    onBuffer: (b) => onBuffer(toMono(new Float32Array(b.data), b.channels), b.sampleRate, b.channels),
  });
  return useMemo(
    () => ({
      async start() {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) throw new MicrophoneDenied(t('Das Mikrofon ist für den Kalender nicht erlaubt. Erlaube es in den Einstellungen des Handys.'));
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await stream.start();
      },
      stop() {
        stream.stop();
      },
    }),
    [stream],
  );
}
