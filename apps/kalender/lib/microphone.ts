import { useMemo } from 'react';
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { t } from '@kiezcoins/sprache/texts';

/** Mikrofon für „Sprechen“: liefert rohe Stücke (Float32, mono) mit ihrer Abtastrate. Im Browser: microphone.web.ts. */
export type Microphone = { start(): Promise<void>; stop(): void };

/** Fehler, wenn das Mikrofon nicht erlaubt ist; der Text erklärt, wo man es erlaubt */
export class MicrophoneDenied extends Error {}

export function useMicrophone(onBuffer: (data: Float32Array, rate: number) => void): Microphone {
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: (b) => onBuffer(new Float32Array(b.data), b.sampleRate),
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
