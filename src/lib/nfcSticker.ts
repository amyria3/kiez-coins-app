/**
 * NFC-Sticker beschreiben, Fassung fürs Web (Daria, 2026-12-01). Web NFC gibt es nur in Chrome auf Android; dort
 * schreibt NDEFReader den Link direkt. Alle anderen Browser melden `stickerWritable` false und zeigen die Anleitung für
 * NFC Tools. Die App nimmt nfcSticker.native.ts (react-native-nfc-manager).
 */
export type StickerResult = 'ok' | 'off' | 'cancel' | 'readOnly' | 'notNdef' | 'tooSmall' | 'unsupported' | 'error';
/** Texte fürs Fenster des iPhones; im Web und auf Android zeigt die App ihre eigenen Hinweise */
export type StickerTexts = { hold: string; done: string; failed: string };

type NdefWriter = { write: (message: { records: { recordType: string; data: string }[] }, options?: { signal?: AbortSignal }) => Promise<void> };
const Reader = (globalThis as unknown as { NDEFReader?: new () => NdefWriter }).NDEFReader;
let abort: AbortController | null = null;

export async function stickerWritable(): Promise<boolean> {
  return typeof Reader === 'function';
}

export async function stickerRadioOff(): Promise<boolean> {
  return false;
}

export async function openStickerSettings(): Promise<void> {}

export async function writeSticker(url: string, _texts: StickerTexts): Promise<StickerResult> {
  if (!Reader) return 'unsupported';
  abort = new AbortController();
  try {
    await new Reader().write({ records: [{ recordType: 'url', data: url }] }, { signal: abort.signal });
    return 'ok';
  } catch (error) {
    const name = (error as { name?: string }).name;
    if (name === 'AbortError') return 'cancel';
    // NFC aus oder Berechtigung verweigert
    if (name === 'NotReadableError' || name === 'NotAllowedError') return 'off';
    if (name === 'NotSupportedError') return 'notNdef';
    return 'error';
  } finally {
    abort = null;
  }
}

export async function cancelSticker(): Promise<void> {
  abort?.abort();
}
