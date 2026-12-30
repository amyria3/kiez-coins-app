import { recognize, stopRecognizing, withoutNoise } from './speech';
import { chunksOf } from './voiceMessage';

/**
 * Ton einer Sprachnachricht (16 kHz, mono) → Text, Stück für Stück auf dem Gerät. `progress` bekommt den Anteil
 * 0…1. Abbrechen über das Signal.
 */
export async function transcribeVoice(audio: Float32Array, progress: (share: number) => void, signal: { cancelled: boolean }): Promise<string> {
  const parts = chunksOf(audio);
  const texts: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (signal.cancelled) {
      await stopRecognizing();
      break;
    }
    progress(i / parts.length);
    // Das erste Stück bestimmt die Sprache, die folgenden behalten sie
    const heard = await recognize(parts[i], i === 0);
    const text = withoutNoise(heard.text).trim();
    if (text) texts.push(text);
  }
  progress(1);
  return texts.join(' ');
}
