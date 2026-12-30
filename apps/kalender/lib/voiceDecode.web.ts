import { speechSupported } from './speech';
import { isOgg, mixDown, oggOpusPackets } from './voiceMessage';

/** Ob dieser Browser Sprachnachrichten aufschreiben kann: Whisper braucht WebGPU */
export const voiceSupported = speechSupported && typeof OfflineAudioContext !== 'undefined';

/**
 * Sprachnachricht im Browser → Ton in 16 kHz, mono. Erst der eigene Weg des Browsers (Chrome, Firefox lesen Ogg Opus);
 * kann er die Datei nicht lesen (Safari bei Ogg), entpackt WebCodecs die Opus-Pakete einzeln. Nichts verlässt den Browser.
 */
export async function decodeVoice(file: string | Blob): Promise<Float32Array> {
  if (typeof file === 'string') throw new Error('voice-decode');
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const context = new OfflineAudioContext(1, 16000, 16000);
    return await resample(await context.decodeAudioData(bytes.slice().buffer));
  } catch (error) {
    if (!isOgg(bytes) || typeof AudioDecoder === 'undefined') throw error;
    return resample(await decodeOpusPackets(bytes));
  }
}

/** Beliebige Rate und Kanäle → 16 kHz mono */
async function resample(buffer: AudioBuffer): Promise<Float32Array> {
  const length = Math.ceil(buffer.duration * 16000);
  if (!length) return new Float32Array(0);
  const context = new OfflineAudioContext(1, length, 16000);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return (await context.startRendering()).getChannelData(0).slice();
}

/** Opus-Pakete aus Ogg mit WebCodecs (Safari ab 26, Chrome, Firefox) */
async function decodeOpusPackets(bytes: Uint8Array): Promise<AudioBuffer> {
  const ogg = oggOpusPackets(bytes);
  if (!ogg) throw new Error('ogg');
  const config = { codec: 'opus', sampleRate: 48000, numberOfChannels: ogg.channels };
  if (!(await AudioDecoder.isConfigSupported(config)).supported) throw new Error('opus');
  const parts: Float32Array[][] = [];
  let failed: unknown = null;
  const decoder = new AudioDecoder({
    output: (data) => {
      const channels = Array.from({ length: data.numberOfChannels }, (_, c) => {
        const plane = new Float32Array(data.numberOfFrames);
        data.copyTo(plane, { planeIndex: c, format: 'f32-planar' });
        return plane;
      });
      parts.push(channels);
      data.close();
    },
    error: (e) => {
      failed = e;
    },
  });
  decoder.configure(config);
  let at = 0;
  for (const packet of ogg.packets) {
    decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round((at / 48000) * 1e6), data: packet }));
    at += 960;
  }
  await decoder.flush();
  decoder.close();
  if (failed) throw failed;
  const mono = parts.map(mixDown);
  const total = mono.reduce((n, p) => n + p.length, 0);
  const all = new Float32Array(total);
  let o = 0;
  for (const p of mono) {
    all.set(p, o);
    o += p.length;
  }
  const audio = all.subarray(Math.min(ogg.preSkip, all.length));
  const buffer = new AudioBuffer({ length: Math.max(1, audio.length), sampleRate: 48000, numberOfChannels: 1 });
  buffer.copyToChannel(audio, 0);
  return buffer;
}
