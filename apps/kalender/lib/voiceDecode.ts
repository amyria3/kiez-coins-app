import { decodeVoice as decodeNative, voiceDecodeReady } from '../modules/voice-decode';

/** Ob dieses Gerät Sprachnachrichten umwandeln kann: iPhone ab dem Build mit dem Modul voice-decode */
export const voiceSupported = voiceDecodeReady;

/** Sprachnachricht (Pfad aus dem Teilen-Menü) → Ton in 16 kHz, mono */
export async function decodeVoice(source: string | Blob): Promise<Float32Array> {
  if (typeof source !== 'string') throw new Error('voice-decode');
  return decodeNative(source);
}
