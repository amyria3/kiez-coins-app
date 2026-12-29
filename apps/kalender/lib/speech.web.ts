/**
 * Im Browser gibt es die eigene Spracherkennung noch nicht: Whisper läuft hier nur als App auf dem Handy (lib/speech.ts).
 * Die Einstiege bleiben dann verborgen.
 */
export const speechSupported = false;
export const MODEL_SIZE = '';
export class Cancelled extends Error {}
export type Heard = { text: string; language: string };
export const speechOn = async () => false;
export const enableSpeech = async (_progress: (share: number) => void) => {};
export const cancelEnable = async () => {};
export const disableSpeech = async () => {};
export const warmUp = async () => {};
export const recognize = async (_audio: Float32Array): Promise<Heard> => ({ text: '', language: '' });
export { to16kHz, level } from './speechAudio';
