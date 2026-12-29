import { useMemo, useRef } from 'react';
import { Buffer } from 'buffer';
import * as FileSystem from 'expo-file-system/legacy';
import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioStream } from 'expo-audio';
import { t } from '@kiezcoins/sprache/texts';
import { fromDecibel, fromWav, toMono } from './speechAudio';

/**
 * Mikrofon für „Sprechen“: liefert rohe Stücke (Float32, mono) mit ihrer Abtastrate. Im Browser: microphone.web.ts.
 *
 * Zwei Wege (2026-12-29): Zuerst der Tonstrom (useAudioStream), der Stück für Stück liefert. Auf Darias iPhone lief er
 * laut Messung, lieferte aber kein einziges Stück. Kommt nach FIRST_PIECE_MS nichts an, nimmt die App stattdessen in eine
 * Datei auf (AVAudioRecorder, WAV 16 kHz, 16 Bit) und liest sie beim Stoppen. Pegel kommen dann aus der Messung des
 * Recorders. Die Datei liegt nur im Zwischenspeicher und wird nach dem Lesen gelöscht.
 */
export type Microphone = { start(): Promise<void>; stop(): Promise<void>; stats(): MicrophoneStats };

/** Was das Mikrofon seit dem letzten Start geliefert hat; steht nach einem Fehlschlag unter der Meldung */
export type MicrophoneStats = { pieces: number; bytes: number; kind: string; running: boolean; way: string };

/** Fehler, wenn das Mikrofon nicht erlaubt ist; der Text erklärt, wo man es erlaubt */
export class MicrophoneDenied extends Error {}

const FIRST_PIECE_MS = 1000;
const METER_EVERY_MS = 100;

export function useMicrophone(onBuffer: (data: Float32Array, rate: number, channels: number) => void, onLevel: (level: number) => void): Microphone {
  const counted = useRef({ pieces: 0, bytes: 0, kind: '–', way: 'Strom' });
  const handlers = useRef({ onBuffer, onLevel });
  handlers.current = { onBuffer, onLevel };
  const timers = useRef<{ check?: ReturnType<typeof setTimeout>; meter?: ReturnType<typeof setInterval> }>({});
  const mode = useRef<'off' | 'stream' | 'file'>('off');

  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: (b) => {
      // Zählt jedes Stück, bevor etwas damit passiert: So zeigt ein Fehlschlag, ob überhaupt Ton ankam
      const c = counted.current;
      c.pieces++;
      c.bytes += b.data?.byteLength ?? 0;
      if (c.pieces === 1) c.kind = Object.prototype.toString.call(b.data).slice(8, -1);
      if (mode.current !== 'stream') return;
      // Liefert das iPhone mehr als einen Kanal (etwa während eines Anrufs), liegen die Werte abwechselnd [L, R, L, R …].
      handlers.current.onBuffer(toMono(new Float32Array(b.data), b.channels), b.sampleRate, b.channels);
    },
  });

  const recorder = useAudioRecorder({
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

  return useMemo(() => {
    const clear = () => {
      clearTimeout(timers.current.check);
      clearInterval(timers.current.meter);
      timers.current = {};
    };

    /** Rückfall: Tonstrom aus, in eine Datei aufnehmen */
    const toFile = async () => {
      if (mode.current !== 'stream') return;
      stream.stop();
      mode.current = 'file';
      counted.current.way = 'Datei';
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (mode.current !== 'file') return;
      recorder.record();
      timers.current.meter = setInterval(() => {
        handlers.current.onLevel(fromDecibel(recorder.getStatus().metering));
      }, METER_EVERY_MS);
    };

    return {
      async start() {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) throw new MicrophoneDenied(t('Das Mikrofon ist für den Kalender nicht erlaubt. Erlaube es in den Einstellungen des Handys.'));
        clear();
        counted.current = { pieces: 0, bytes: 0, kind: '–', way: 'Strom' };
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        mode.current = 'stream';
        await stream.start();
        timers.current.check = setTimeout(() => {
          if (mode.current === 'stream' && counted.current.pieces === 0) toFile().catch(() => undefined);
        }, FIRST_PIECE_MS);
      },
      async stop() {
        const was = mode.current;
        mode.current = 'off';
        clear();
        if (was === 'stream') return stream.stop();
        if (was !== 'file') return;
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
        return { ...counted.current, running: mode.current === 'file' ? recorder.isRecording : stream.isStreaming };
      },
    };
  }, [stream, recorder]);
}
