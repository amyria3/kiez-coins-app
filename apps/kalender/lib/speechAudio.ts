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
