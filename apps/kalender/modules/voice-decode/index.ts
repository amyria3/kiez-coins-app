import { Buffer } from 'buffer';
import * as FileSystem from 'expo-file-system/legacy';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { Platform } from 'react-native';

import { oggOpusPackets } from '../../lib/voiceMessage';

type Native = {
  decodeOpus(packets: string[], channels: number, preSkip: number): Promise<string>;
  decodeFile(path: string): Promise<string>;
  /** Fehlt in Builds vor dem mit Apples Spracherkennung */
  appleSpeechAvailable?(): Promise<boolean>;
  transcribeApple?(pcm: string, language: string): Promise<string | null>;
  addListener?(event: 'onAppleText', listener: (e: { text: string }) => void): EventSubscription;
  addListener?(event: 'onAppleLoad', listener: (e: { share: number }) => void): EventSubscription;
};

// Fehlt in Builds vor dem 01.01.2027 und auf Android: dann gibt es Sprachnachrichten nur im Browser
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('VoiceDecode') : null;

/** Ob dieser Build Sprachnachrichten umwandeln kann */
export const voiceDecodeReady = !!native;

/** PCM16 als Base64 → Float32, −1…1 */
function fromPcm16(base64: string): Float32Array {
  const bytes = Buffer.from(base64, 'base64');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(Math.floor(bytes.byteLength / 2));
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 32768;
  return out;
}

/** Sprachnachricht aus dem Teilen-Menü → Ton in 16 kHz, mono. Bleibt auf dem Gerät. */
export async function decodeVoice(path: string): Promise<Float32Array> {
  if (!native) throw new Error('voice-decode');
  const base64 = await FileSystem.readAsStringAsync(path, { encoding: FileSystem.EncodingType.Base64 });
  const ogg = oggOpusPackets(new Uint8Array(Buffer.from(base64, 'base64')));
  if (ogg) return fromPcm16(await native.decodeOpus(ogg.packets.map((p) => Buffer.from(p).toString('base64')), ogg.channels, ogg.preSkip));
  return fromPcm16(await native.decodeFile(path));
}

/** PCM16 als Base64, für Apples Spracherkennung */
function toPcm16(audio: Float32Array): string {
  const out = Buffer.alloc(audio.length * 2);
  for (let i = 0; i < audio.length; i++) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(audio[i] * 32767))), i * 2);
  return out.toString('base64');
}

/** Ob Apples Spracherkennung auf diesem iPhone läuft (iOS 26, passende Hardware) */
export async function appleSpeechReady(): Promise<boolean> {
  try {
    return !!native?.appleSpeechAvailable && (await native.appleSpeechAvailable());
  } catch {
    return false;
  }
}

/**
 * Sprachnachricht mit Apples Spracherkennung auf dem Gerät aufschreiben (SpeechTranscriber, sonst DictationTranscriber).
 * `null`: Apple kann die Sprache nicht oder die Dateien dafür laden nicht; dann schreibt unser Sprachmodell auf.
 * `onLoad`: Anteil der Sprachdateien von Apple, nur wenn sie beim ersten Mal laden.
 */
export async function transcribeApple(
  audio: Float32Array,
  language: string,
  onPart: (soFar: string) => void,
  onLoad: (share: number) => void,
): Promise<string | null> {
  if (!native?.transcribeApple) return null;
  const sub = native.addListener?.('onAppleText', (e) => onPart(e.text));
  const load = native.addListener?.('onAppleLoad', (e) => onLoad(e.share));
  try {
    return await native.transcribeApple(toPcm16(audio), language);
  } catch {
    return null;
  } finally {
    sub?.remove();
    load?.remove();
  }
}
