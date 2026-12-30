import { Buffer } from 'buffer';
import * as FileSystem from 'expo-file-system/legacy';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { oggOpusPackets } from '../../lib/voiceMessage';

type Native = {
  decodeOpus(packets: string[], channels: number, preSkip: number): Promise<string>;
  decodeFile(path: string): Promise<string>;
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
