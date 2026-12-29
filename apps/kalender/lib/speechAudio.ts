/**
 * Reine Tonrechnung für die Spracherkennung (lib/speech.ts), ohne React Native, damit sie sich testen lässt.
 */

/** Stücke aus dem Mikrofon zusammensetzen und auf 16 kHz bringen (Whisper rechnet nur in 16 kHz). */
export function to16kHz(chunks: Float32Array[], rate: number): Float32Array {
  const length = chunks.reduce((n, s) => n + s.length, 0);
  const all = new Float32Array(length);
  let at = 0;
  for (const s of chunks) {
    all.set(s, at);
    at += s.length;
  }
  if (rate === 16000) return all;
  // Mittelwert über jedes Fenster: einfacher Tiefpass, reicht für Sprache
  const step = rate / 16000;
  const out = new Float32Array(Math.floor(length / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step);
    const b = Math.min(length, Math.floor((i + 1) * step));
    let sum = 0;
    for (let j = a; j < b; j++) sum += all[j];
    out[i] = b > a ? sum / (b - a) : 0;
  }
  return out;
}

/**
 * Leise Aufnahmen anheben. expo-audio nimmt auf dem iPhone im Modus „measurement“ auf, ohne automatische Verstärkung;
 * Sprache kommt dann sehr leise an, und Whisper schreibt bei zu leisem Ton Geräusche wie „*shriek*“. Hebt so an,
 * dass der lauteste Wert bei 0,9 liegt, höchstens um das 30-Fache, damit Rauschen in der Stille nicht zum Satz wird.
 */
export function louder(audio: Float32Array): Float32Array {
  let peak = 0;
  for (let i = 0; i < audio.length; i++) peak = Math.max(peak, Math.abs(audio[i]));
  if (peak === 0 || peak >= 0.9) return audio;
  const gain = Math.min(30, 0.9 / peak);
  const out = new Float32Array(audio.length);
  for (let i = 0; i < audio.length; i++) out[i] = audio[i] * gain;
  return out;
}

/** Abwechselnd abgelegte Kanäle [L, R, L, R …] zu einem mitteln */
export function toMono(data: Float32Array, channels: number): Float32Array {
  if (channels <= 1) return data;
  const out = new Float32Array(Math.floor(data.length / channels));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += data[i * channels + c];
    out[i] = sum / channels;
  }
  return out;
}

/**
 * Was Whisper bei Geräuschen statt Wörtern schreibt: „*shriek*“, „[Musik]“, „(Applaus)“, „♪“. Das ist kein Satz.
 * Entfernt solche Stücke; bleibt kein Buchstabe übrig, gilt die Aufnahme als nicht verstanden.
 */
export function withoutNoise(text: string): string {
  const rest = text
    .replace(/\*[^*]*\*/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[♪♫]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /\p{L}/u.test(rest) ? rest : '';
}

/**
 * Ton als 16-Bit-PCM (little endian). whisper.rn liest Rohdaten in `transcribeData` nur so (decodePcm16 in
 * RNWhisperJSI.cpp). Float32 direkt übergeben las es als 16-Bit-Werte: Rauschen, daraus wurde „*shriek*“.
 */
export function pcm16(audio: Float32Array): ArrayBuffer {
  const out = new ArrayBuffer(audio.length * 2);
  const view = new DataView(out);
  for (let i = 0; i < audio.length; i++) view.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, audio[i])) * 32767), true);
  return out;
}

/** Ton als WAV-Datei (16 Bit, mono), zum Anhören der Aufnahme */
export function wav(audio: Float32Array, rate: number): Uint8Array {
  const bytes = new Uint8Array(44 + audio.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + audio.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, audio.length * 2, true);
  for (let i = 0; i < audio.length; i++) view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, audio[i])) * 32767), true);
  return bytes;
}

/**
 * Liest eine WAV-Datei mit 16-Bit-PCM (so schreibt sie der Rückfall-Weg des Mikrofons): mono gemittelt, Werte −1…1.
 * Sucht den Abschnitt „data“, weil iOS davor weitere Abschnitte (etwa „FLLR“) einfügt.
 */
export function fromWav(bytes: Uint8Array): { audio: Float32Array; rate: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const name = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  let channels = 1;
  let rate = 16000;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const size = view.getUint32(at + 4, true);
    if (name(at) === 'fmt ') {
      channels = view.getUint16(at + 10, true) || 1;
      rate = view.getUint32(at + 12, true);
    } else if (name(at) === 'data') {
      const end = Math.min(bytes.length, at + 8 + size);
      const values = Math.floor((end - at - 8) / 2);
      const pcm = new Float32Array(values);
      for (let i = 0; i < values; i++) pcm[i] = view.getInt16(at + 8 + i * 2, true) / 32768;
      return { audio: toMono(pcm, channels), rate };
    }
    at += 8 + size + (size % 2);
  }
  return { audio: new Float32Array(0), rate };
}

/** Pegel in dBFS (so meldet ihn die Aufnahme in eine Datei) als Wert 0…1 wie `level`; −120 dB und weniger heißt: kein Signal */
export function fromDecibel(db: number | undefined): number {
  return db === undefined || !Number.isFinite(db) || db <= -120 ? 0 : Math.min(1, Math.pow(10, db / 20));
}

/** Lautstärke eines Stücks (RMS), für die Anzeige und um das Ende des Satzes zu erkennen */
export function level(s: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += s[i] * s[i];
  return Math.sqrt(sum / Math.max(1, s.length));
}

/** Ab diesem Pegel gilt ein Stück als gesprochen */
export const SPEECH_LEVEL = 0.02;
/** So lange still nach dem ersten Wort, dann ist der Satz zu Ende */
export const SILENCE_MS = 1400;
/** Höchstens so lange zuhören */
export const MAX_MS = 20000;

/**
 * Ist der Satz zu Ende? Erst wenn schon gesprochen wurde und danach `SILENCE_MS` Stille war, oder nach `MAX_MS`.
 * Wer nichts sagt, wird nicht abgeschnitten: Ohne erstes Wort wartet die App bis `MAX_MS`.
 */
export function sentenceDone(spokeAt: number | null, lastLoudAt: number | null, startedAt: number, now: number): boolean {
  if (now - startedAt >= MAX_MS) return true;
  return spokeAt !== null && lastLoudAt !== null && now - lastLoudAt >= SILENCE_MS;
}
