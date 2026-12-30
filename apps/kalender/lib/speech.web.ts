import Constants from 'expo-constants';
import { ShownError } from '@kiezcoins/daten/lib/errors';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Sprechen im Browser (Maria Arkadieff, 2026-12-29: „Was mir hier auch fehlt, ist die Spracheingabe“, am Mac). Dasselbe
 * Modell wie auf dem iPhone (Whisper large-v3-turbo), hier über WebGPU mit transformers.js in einem Worker
 * (`public/sprechen/worker.js`). Der Ton verlässt das Gerät nicht. Die eingebaute Erkennung der Browser scheidet aus:
 * Safari und Chrome schicken den Ton an Apple oder Google.
 *
 * Nichts davon lädt, bevor jemand „Sprechen“ einschaltet: Worker, transformers.js und WASM kommen erst mit dem ersten
 * Erkennen, das Modell erst mit dem Ja beim Einschalten.
 */

/** Ohne WebGPU wäre das Erkennen zu langsam (eine Minute je Satz), dann zeigt der Kalender „Sprechen“ nicht */
export const speechSupported = typeof navigator !== 'undefined' && 'gpu' in navigator;

/** Modellversion wie in worker.js; die Größen sind die beiden q4f16-Dateien, gemessen am 29.12.2026 */
const MODEL_URL = 'https://huggingface.co/onnx-community/whisper-large-v3-turbo/resolve/20ccdf3fb3c2a33b7f66a4da0ce50b4b1c2db0c0/onnx/';
const MODEL_FILES: Record<string, number> = { 'encoder_model_q4f16.onnx': 369_974_078, 'decoder_model_merged_q4f16.onnx': 193_505_017 };
const MODEL_BYTES = Object.values(MODEL_FILES).reduce((a, b) => a + b, 0);
/** Für Texte: „563 MB“ */
export const MODEL_SIZE = `${Math.round(MODEL_BYTES / 1e6)} MB`;
/** Satz beim Einschalten (Wortlaut Maria Arkadieff, 2026-12-29), ganz als Schlüssel für t(), {size} = MODEL_SIZE */
export const ASK_TEXT =
  'Um Termine per Spracheingabe zu ändern, muss der Kalender das Sprachmodell herunterladen ({size}, am besten im WLAN). Die Aufnahme verlässt Dein Gerät nicht. Ist das lokale Sprachmodell zu schwach, kannst Du den erkannten Satz mit Titel und Zeit passender Termine per Knopfdruck an unseren Claude-Account senden.';
/** Wo das Modell liegt, für den Schalter unter Dein Konto */
export const ON_TEXT = 'Eingeschaltet, das Sprachmodell liegt in diesem Browser ({size}).';

const KEY = 'kalender:sprechen';
// Zwischenspeicher von transformers.js (Cache API)
const CACHE = 'transformers-cache';

export class Cancelled extends Error {}
export type Heard = { text: string; language: string };

const base = () => `${(Constants.expoConfig?.experiments?.baseUrl ?? '').replace(/\/$/, '')}/sprechen/`;

let worker: Worker | null = null;
let next = 0;
const waiting = new Map<number, { done: (v: unknown) => void; fail: (e: Error) => void; progress?: (file: string, loaded: number) => void }>();

function call<T>(message: Record<string, unknown>, progress?: (file: string, loaded: number) => void, transfer: Transferable[] = []): Promise<T> {
  if (!worker) {
    worker = new Worker(`${base()}worker.js`, { type: 'module' });
    worker.addEventListener('message', ({ data }) => {
      const wait = waiting.get(data.id);
      if (!wait) return;
      if (data.type === 'progress') return wait.progress?.(data.file, data.loaded);
      waiting.delete(data.id);
      if (data.type === 'done') wait.done(data.heard);
      else wait.fail(new Error(data.message));
    });
  }
  const id = ++next;
  return new Promise<T>((done, fail) => {
    waiting.set(id, { done: done as (v: unknown) => void, fail, progress });
    worker!.postMessage({ ...message, id }, transfer);
  });
}

async function modelCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(CACHE);
  const found = await Promise.all(Object.keys(MODEL_FILES).map((f) => cache.match(MODEL_URL + f)));
  return found.every(Boolean);
}

export async function speechOn(): Promise<boolean> {
  if (!speechSupported || localStorage.getItem(KEY) !== 'an') return false;
  return modelCached().catch(() => false);
}

let cancelled = false;

/** Prüft WebGPU, lädt das Modell einmal herunter und in die Grafikkarte, `progress` von 0 bis 1 */
export async function enableSpeech(progress: (share: number) => void): Promise<void> {
  cancelled = false;
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
  const adapter = await gpu?.requestAdapter().catch(() => null);
  if (!adapter?.features.has('shader-f16')) {
    throw new ShownError(t('Dieser Browser kann das Sprachmodell nicht rechnen. Am Mac geht es in Safari ab Version 26 und in Chrome.'));
  }
  const loaded: Record<string, number> = {};
  const load = call<void>({ type: 'load' }, (file, bytes) => {
    if (cancelled) return;
    const name = file.split('/').pop() ?? '';
    if (!(name in MODEL_FILES)) return;
    loaded[name] = bytes;
    progress(Math.min(0.99, Object.values(loaded).reduce((a, b) => a + b, 0) / MODEL_BYTES));
  });
  const stop = new Promise<never>((_, fail) => {
    const poll = setInterval(() => {
      if (!cancelled) return;
      clearInterval(poll);
      fail(new Cancelled());
    }, 200);
    load.finally(() => clearInterval(poll)).catch(() => undefined);
  });
  await Promise.race([load, stop]);
  progress(1);
  localStorage.setItem(KEY, 'an');
}

/** Abbrechen: Der Worker hört sofort auf, schon Geladenes bleibt im Zwischenspeicher für das nächste Mal */
export async function cancelEnable(): Promise<void> {
  cancelled = true;
  worker?.terminate();
  worker = null;
  for (const wait of waiting.values()) wait.fail(new Cancelled());
  waiting.clear();
}

/** Ausschalten gibt den Platz frei: Das Modell wird aus dem Browser gelöscht */
export async function disableSpeech(): Promise<void> {
  localStorage.setItem(KEY, 'aus');
  await cancelEnable();
  if (typeof caches !== 'undefined') await caches.delete(CACHE).catch(() => false);
}

/** Lädt Worker und Modell aus dem Zwischenspeicher, während jemand spricht */
export async function warmUp(): Promise<void> {
  await call<void>({ type: 'load' });
}

let fresh = true;

/** Ton als Float32 in 16 kHz → Text und erkannte Sprache. `newSentence` erkennt die Sprache neu. */
export async function recognize(audio: Float32Array, newSentence = false): Promise<Heard> {
  const copy = audio.slice();
  const heard = await call<Heard>({ type: 'recognize', audio: copy, fresh: fresh || newSentence }, undefined, [copy.buffer]);
  // Nach dem fertigen Satz beginnt das nächste Gespräch ohne gemerkte Sprache
  fresh = newSentence;
  return heard;
}

/** Im Browser rechnet ein Zwischenergebnis nur kurz, hier gibt es nichts abzubrechen */
export async function stopRecognizing(): Promise<void> {}

/** Neues Gespräch: Sprache beim nächsten Erkennen neu bestimmen */
export function newConversation(): void {
  fresh = true;
}

export { to16kHz, level, louder, withoutNoise } from './speechAudio';
