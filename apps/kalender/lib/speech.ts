import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
// Einstieg über „./index“: Das Paket nennt in `exports` nur Unterpfade, keinen Wurzeleintrag
import { initWhisper, type WhisperContext } from 'whisper.rn/index';
import { ShownError } from '@kiezcoins/daten/lib/errors';
import { t } from '@kiezcoins/sprache/texts';
import { pcm16 } from './speechAudio';

/**
 * Eigene Spracherkennung (Maria, 2026-12-29: Siri versteht zu schlecht, „unsere App [soll] eine eigene Technologie dafür
 * nutzen“, auch bei starkem Akzent und in der Muttersprache). Whisper large-v3-turbo läuft auf dem Handy (whisper.rn,
 * Metal): Der Ton verlässt das Gerät nicht, keine Kosten je Anfrage. Das Modell erkennt die Sprache selbst, auch
 * Ukrainisch, Arabisch, Hebräisch, Türkisch und Persisch.
 *
 * Eingeschaltet wird nur, wenn jemand selbst sprechen will (erster Tipp auf „Sprechen“, ein Einstieg wie Siri oder der
 * Schalter unter Dein Konto), nie von selbst und nie mitten in etwas anderem (Maria, 2026-12-29: „der Moment muss
 * günstig sein“). Darum ist die Funktion hier ausnahmsweise erst nach dem Einschalten da: Sie braucht 574 MB und das
 * Mikrofon, beides gibt nur die Person selbst frei.
 */
export const speechSupported = true;

/** Modell aus dem whisper.cpp-Verzeichnis (MIT), quantisiert (q5_0). Das Herunterladen schickt nichts mit. */
const MODEL = 'ggml-large-v3-turbo-q5_0.bin';
const MODEL_URL = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${MODEL}`;
const MODEL_BYTES = 574_041_195;
/** Für Texte: „574 MB“ */
export const MODEL_SIZE = `${Math.round(MODEL_BYTES / 1e6)} MB`;
/** Satz beim Einschalten (Wortlaut Maria Arkadieff, 2026-12-29), ganz als Schlüssel für t(), {size} = MODEL_SIZE */
export const ASK_TEXT =
  'Um Termine per Spracheingabe zu ändern, muss der Kalender das Sprachmodell herunterladen ({size}, am besten im WLAN). Die Aufnahme verlässt Dein Gerät nicht. Ist das lokale Sprachmodell zu schwach, kannst Du den erkannten Satz mit Titel und Zeit passender Termine per Knopfdruck an unseren Claude-Account senden.';
/** Wo das Modell liegt, für den Schalter unter Dein Konto */
export const ON_TEXT = 'Eingeschaltet, das Sprachmodell liegt auf diesem Handy ({size}).';

const KEY = 'kalender:sprechen';
const folder = () => `${FileSystem.documentDirectory}sprache`;
const modelPath = () => `${folder()}/${MODEL}`;

export async function speechOn(): Promise<boolean> {
  if ((await AsyncStorage.getItem(KEY).catch(() => null)) !== 'an') return false;
  const info = await FileSystem.getInfoAsync(modelPath()).catch(() => null);
  return !!info?.exists && info.size === MODEL_BYTES;
}

export class Cancelled extends Error {}

let download: FileSystem.DownloadResumable | null = null;

/** Lädt das Modell einmal herunter, `progress` von 0 bis 1. Abbrechen mit `cancelEnable`. */
export async function enableSpeech(progress: (share: number) => void): Promise<void> {
  const target = modelPath();
  const info = await FileSystem.getInfoAsync(target);
  if (!(info.exists && info.size === MODEL_BYTES)) {
    await FileSystem.makeDirectoryAsync(folder(), { intermediates: true }).catch(() => {});
    const part = `${target}.teil`;
    download = FileSystem.createDownloadResumable(MODEL_URL, part, {}, (p) => progress(p.totalBytesWritten / MODEL_BYTES));
    try {
      const done = await download.downloadAsync();
      if (!done) throw new Cancelled();
      const got = await FileSystem.getInfoAsync(part);
      if (!got.exists || got.size !== MODEL_BYTES) throw new ShownError(t('Das Sprachmodell kam nicht vollständig an. Versuch es noch einmal, am besten im WLAN.'));
      await FileSystem.moveAsync({ from: part, to: target });
    } finally {
      download = null;
    }
  }
  progress(1);
  await AsyncStorage.setItem(KEY, 'an');
}

export async function cancelEnable(): Promise<void> {
  const d = download;
  download = null;
  await d?.cancelAsync().catch(() => {});
}

/** Ausschalten gibt den Platz frei: Das Modell wird gelöscht. */
export async function disableSpeech(): Promise<void> {
  await AsyncStorage.setItem(KEY, 'aus');
  await context?.release().catch(() => {});
  context = null;
  await FileSystem.deleteAsync(folder(), { idempotent: true }).catch(() => {});
}

let context: WhisperContext | null = null;

/** Lädt das Modell in den Speicher (beim ersten Mal ein bis zwei Sekunden). Früh aufrufen, während jemand spricht. */
export async function warmUp(): Promise<WhisperContext> {
  if (!context) context = await initWhisper({ filePath: modelPath(), useGpu: true, useCoreMLIos: false });
  return context;
}

export type Heard = { text: string; language: string };

// Die laufende Erkennung, damit der fertige Satz nicht auf ein halbes Zwischenergebnis warten muss
let running: (() => Promise<void>) | null = null;

/** Ton als Float32 in 16 kHz, mono → Text und erkannte Sprache. Läuft ganz auf dem Handy. */
export async function recognize(audio: Float32Array, _newSentence = false): Promise<Heard> {
  // Ohne Ton gar nicht erst rechnen: whisper.rn bricht dann mit „Invalid audio data“ ab
  if (audio.length < 1600) return { text: '', language: '' };
  // Jeder Schritt mit eigenem Text, damit ein Foto des Fensters zeigt, wo es hängt
  const c = await warmUp().catch((error: unknown) => {
    throw new ShownError(t('Die App konnte das Sprachmodell nicht laden: {reason}', { reason: error instanceof Error ? error.message : String(error) }));
  });
  // temperatureInc 0: kein zweiter und dritter Durchgang, wenn Whisper unsicher ist. Der kostet auf älteren
  // iPhones jeweils so viel wie der erste.
  const { stop, promise } = c.transcribeData(pcm16(audio), { language: 'auto', maxThreads: 4, temperatureInc: 0 });
  running = stop;
  try {
    const { result, language } = await promise.catch((error: unknown) => {
      throw new ShownError(t('Beim Aufschreiben ging etwas schief: {reason}', { reason: error instanceof Error ? error.message : String(error) }));
    });
    return { text: result.trim(), language };
  } finally {
    if (running === stop) running = null;
  }
}

/** Bricht die laufende Erkennung ab, ihr Ergebnis bleibt dann leer oder halb */
export async function stopRecognizing(): Promise<void> {
  const stop = running;
  running = null;
  await stop?.().catch(() => {});
}

/** Whisper auf dem Handy erkennt die Sprache bei jedem Stück selbst, hier gibt es nichts zurückzusetzen */
export function newConversation(): void {}

export { to16kHz, level, louder, withoutNoise } from './speechAudio';
