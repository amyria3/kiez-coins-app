import { Buffer } from 'buffer';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { wav } from './speechAudio';

/**
 * Messwerkzeug nach einem Fehlschlag beim Sprechen (2026-12-29): Die letzte Aufnahme anhören, so wie das Sprachmodell
 * sie bekam. So hört man, ob das Mikrofon Sprache aufnimmt oder Rauschen. Die Datei liegt nur im Zwischenspeicher des
 * Handys und wird beim Schließen des Fensters gelöscht; nichts verlässt das Gerät.
 */
const file = () => `${FileSystem.cacheDirectory}sprechen-letzte-aufnahme.wav`;
let player: AudioPlayer | null = null;

export const canPlayBack = true;

export async function playBack(audio: Float32Array): Promise<void> {
  await FileSystem.writeAsStringAsync(file(), Buffer.from(wav(audio, 16000)).toString('base64'), { encoding: FileSystem.EncodingType.Base64 });
  // Nach dem Aufnehmen steht das iPhone auf „nur aufnehmen“; zum Abspielen umstellen, auch bei Stummschalter
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  player?.remove();
  player = createAudioPlayer({ uri: file() });
  player.play();
}

export async function forgetRecording(): Promise<void> {
  player?.remove();
  player = null;
  await FileSystem.deleteAsync(file(), { idempotent: true }).catch(() => {});
}
