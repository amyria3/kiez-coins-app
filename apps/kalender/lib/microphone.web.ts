import { useMemo, useRef } from 'react';
import Constants from 'expo-constants';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Mikrofon im Browser für „Sprechen“ (Maria Arkadieff, 2026-12-29): getUserMedia und ein AudioWorklet
 * (`public/sprechen/microphone.js`), das die Stücke roh weitergibt. Der Ton bleibt auf dem Gerät.
 */
export type Microphone = { start(): Promise<void>; stop(): Promise<void>; stats(): MicrophoneStats };

export type MicrophoneStats = { pieces: number; bytes: number; kind: string; running: boolean; way: string };

export class MicrophoneDenied extends Error {}

// onLevel braucht nur der Rückfall auf dem Handy; im Browser kommen die Pegel aus den Stücken
export function useMicrophone(onBuffer: (data: Float32Array, rate: number, channels: number) => void, _onLevel?: (level: number) => void): Microphone {
  const handler = useRef(onBuffer);
  handler.current = onBuffer;
  const running = useRef<{ context: AudioContext; media: MediaStream } | null>(null);
  const counted = useRef({ pieces: 0, bytes: 0, kind: '–' });
  return useMemo(
    () => ({
      async start() {
        let media: MediaStream;
        try {
          media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
        } catch {
          throw new MicrophoneDenied(t('Das Mikrofon ist für den Kalender nicht erlaubt. Erlaube es in den Einstellungen des Browsers für diese Seite.'));
        }
        const context = new AudioContext();
        const base = (Constants.expoConfig?.experiments?.baseUrl ?? '').replace(/\/$/, '');
        await context.audioWorklet.addModule(`${base}/sprechen/microphone.js`);
        const node = new AudioWorkletNode(context, 'kalender-mikrofon');
        counted.current = { pieces: 0, bytes: 0, kind: 'Float32Array' };
        node.port.onmessage = ({ data }) => {
          counted.current.pieces++;
          counted.current.bytes += (data as Float32Array).byteLength;
          handler.current(data as Float32Array, context.sampleRate, 1);
        };
        context.createMediaStreamSource(media).connect(node);
        running.current = { context, media };
      },
      async stop() {
        const r = running.current;
        running.current = null;
        if (!r) return;
        r.media.getTracks().forEach((t) => t.stop());
        r.context.close().catch(() => undefined);
      },
      stats() {
        return { ...counted.current, running: running.current !== null, way: 'Strom' };
      },
    }),
    [],
  );
}
