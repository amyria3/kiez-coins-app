/**
 * Sprachnachrichten aus WhatsApp, Telegram und Signal für „Aus einer Nachricht“ (Maria Arkadieff, 2026-12-30: „dass
 * sie auch für Voice-Nachrichten funktioniert“, auf dem Gerät, höchstens 5 Minuten). Der Ton wird auf dem Gerät
 * aufgeschrieben und dann wie eine Textnachricht gelesen; er verlässt das Gerät nie.
 *
 * Messenger schicken Sprachnachrichten als Opus in Ogg (WhatsApp „.opus“, Telegram „.ogg“). Safari und iOS lesen
 * Ogg nicht verlässlich, darum zerlegt die App die Datei selbst in Opus-Pakete; das Entpacken übernimmt dann der
 * Browser (WebCodecs) oder iOS (AVAudioConverter). Whisper hört je 30 Sekunden, darum teilt `chunksOf` den Ton an
 * leisen Stellen.
 *
 * Reine Logik ohne React Native, getestet in tests/voiceMessage.test.ts.
 */

/** Längste Sprachnachricht, die die App aufschreibt (Maria, 2026-12-30: „fünfminütige Nachricht“) */
export const MAX_VOICE_SECONDS = 300;

export type OggOpus = {
  channels: number;
  /** Stille am Anfang in 48-kHz-Schritten, die der Decoder wegwerfen muss */
  preSkip: number;
  /** Opus-Pakete ohne Kopf und Tags */
  packets: Uint8Array[];
  /** Länge in Sekunden laut letzter Seite */
  seconds: number;
};

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

export const isOgg = (b: Uint8Array) => b.length > 4 && ascii(b, 0, 4) === 'OggS';

/** Zerlegt eine Ogg-Datei mit Opus in Pakete (RFC 3533, RFC 7845); nur der erste Datenstrom zählt */
export function oggOpusPackets(b: Uint8Array): OggOpus | null {
  if (!isOgg(b)) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const packets: Uint8Array[] = [];
  let serial: number | null = null;
  let part: Uint8Array[] = [];
  let lastGranule = 0;
  let at = 0;
  while (at + 27 <= b.length && ascii(b, at, 4) === 'OggS') {
    const segments = b[at + 26];
    const table = b.subarray(at + 27, at + 27 + segments);
    let data = at + 27 + segments;
    const pageSerial = view.getUint32(at + 14, true);
    const granule = view.getUint32(at + 6, true) + view.getUint32(at + 10, true) * 2 ** 32;
    const mine = serial === null || pageSerial === serial;
    if (serial === null) serial = pageSerial;
    for (const size of table) {
      if (mine) part.push(b.subarray(data, data + size));
      data += size;
      if (size < 255 && mine) {
        const length = part.reduce((n, p) => n + p.length, 0);
        const packet = new Uint8Array(length);
        let o = 0;
        for (const p of part) {
          packet.set(p, o);
          o += p.length;
        }
        packets.push(packet);
        part = [];
      }
    }
    if (mine && granule < 2 ** 52) lastGranule = Math.max(lastGranule, granule);
    at = data;
  }
  const head = packets[0];
  if (!head || head.length < 19 || ascii(head, 0, 8) !== 'OpusHead') return null;
  const headView = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const channels = head[9];
  const preSkip = headView.getUint16(10, true);
  const audio = packets.slice(1).filter((p) => !(p.length >= 8 && ascii(p, 0, 8) === 'OpusTags'));
  return { channels, preSkip, packets: audio, seconds: Math.max(0, (lastGranule - preSkip) / 48000) };
}

/**
 * Teilt Ton (16 kHz, mono) in Stücke von höchstens `maxSeconds`, je an der leisesten Stelle der letzten
 * `lookSeconds`, damit kein Wort mitten durchgeschnitten wird.
 */
export function chunksOf(audio: Float32Array, rate = 16000, maxSeconds = 28, lookSeconds = 3): Float32Array[] {
  const max = Math.floor(maxSeconds * rate);
  const look = Math.floor(lookSeconds * rate);
  const window = Math.floor(rate / 50);
  const out: Float32Array[] = [];
  let from = 0;
  while (audio.length - from > max) {
    let cut = from + max;
    let quietest = Infinity;
    for (let at = from + max - look; at + window <= from + max; at += window) {
      let sum = 0;
      for (let i = at; i < at + window; i++) sum += audio[i] * audio[i];
      if (sum < quietest) {
        quietest = sum;
        cut = at + Math.floor(window / 2);
      }
    }
    out.push(audio.subarray(from, cut));
    from = cut;
  }
  if (audio.length > from) out.push(audio.subarray(from));
  return out;
}

/** Mehrere Kanäle zu einem, Werte −1…1 */
export function mixDown(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i] += c[i] / channels.length;
  return out;
}
