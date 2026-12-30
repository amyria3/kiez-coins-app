import { useEffect, useMemo, useRef } from 'react';
import { Buffer } from 'buffer';
import * as FileSystem from 'expo-file-system/legacy';
import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { t } from '@kiezcoins/sprache/texts';
import { fromDecibel, fromWav } from './speechAudio';

/**
 * Mikrofon für „Sprechen“ auf dem Handy (Stand 2026-12-30): nimmt in eine Datei auf (AVAudioRecorder, WAV 16 kHz,
 * 16 Bit) und liefert den ganzen Ton beim Stoppen als ein Stück. Pegel für die Anzeige kommen währenddessen aus der
 * Messung des Recorders. Die Datei liegt nur im Zwischenspeicher und wird nach dem Lesen gelöscht.
 *
 * Grund: Der Tonstrom von expo-audio (useAudioStream) meldete auf Darias iPhone „läuft“, lieferte aber kein einziges
 * Stück (Messung 29.12., 23:48). Der Umweg „erst Strom, nach 1 s Datei“ verlor die erste Sekunde. Die Aufnahme in eine
 * Datei kam an (Test 30.12., 00:22). Im Browser: microphone.web.ts.
 */
export type Microphone = { start(): Promise<void>; stop(): Promise<void>; stats(): MicrophoneStats };

/** Was das Mikrofon seit dem letzten Start geliefert hat; steht nach einem Fehlschlag unter der Meldung */
export type MicrophoneStats = { pieces: number; bytes: number; kind: string; running: boolean; way: string };

/** Fehler, wenn das Mikrofon nicht erlaubt ist; der Text erklärt, wo man es erlaubt */
export class MicrophoneDenied extends Error {}

const METER_EVERY_MS = 100;
// Fester Name: Jede Aufnahme überschreibt die letzte. Bricht die App mitten in einer Aufnahme ab, bleibt höchstens diese
// eine Datei liegen, und sie wird beim nächsten Öffnen des Kalenders gelöscht.
const FILE_NAME = 'sprechen-aufnahme';
const leftover = () => `${FileSystem.cacheDirectory}ExpoAudio/${FILE_NAME}.wav`;

export function useMicrophone(onBuffer: (data: Float32Array, rate: number, channels: number) => void, onLevel: (level: number) => void): Microphone {
  const counted = useRef({ pieces: 0, bytes: 0, kind: 'WAV', way: 'Datei' });
  const handlers = useRef({ onBuffer, onLevel });
  handlers.current = { onBuffer, onLevel };
  const meter = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const recording = useRef(false);

  useEffect(() => {
    FileSystem.deleteAsync(leftover(), { idempotent: true }).catch(() => undefined);
  }, []);

  const recorder = useAudioRecorder({
    fileName: FILE_NAME,
    extension: '.wav',
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 256000,
    isMeteringEnabled: true,
    android: { extension: '.wav', outputFormat: 'default', audioEncoder: 'default' },
    ios: {
      extension: '.wav',
      outputFormat: IOSOutputFormat.LINEARPCM,
      audioQuality: AudioQuality.HIGH,
      linearPCMBitDepth: 16,
      linearPCMIsBigEndian: false,
      linearPCMIsFloat: false,
    },
    web: {},
  });

  return useMemo(
    () => ({
      async start() {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) throw new MicrophoneDenied(t('Das Mikrofon ist für den Kalender nicht erlaubt. Erlaube es in den Einstellungen des Handys.'));
        clearInterval(meter.current);
        counted.current = { pieces: 0, bytes: 0, kind: 'WAV', way: 'Datei' };
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        recording.current = true;
        meter.current = setInterval(() => {
          handlers.current.onLevel(fromDecibel(recorder.getStatus().metering));
        }, METER_EVERY_MS);
      },
      async stop() {
        clearInterval(meter.current);
        if (!recording.current) return;
        recording.current = false;
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) return;
        try {
          const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
          const { audio, rate } = fromWav(new Uint8Array(Buffer.from(base64, 'base64')));
          counted.current.bytes = audio.length * 2;
          counted.current.pieces = audio.length > 0 ? 1 : 0;
          if (audio.length > 0) handlers.current.onBuffer(audio, rate, 1);
        } finally {
          await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
        }
      },
      stats() {
        return { ...counted.current, running: recorder.isRecording };
      },
    }),
    [recorder],
  );
}
