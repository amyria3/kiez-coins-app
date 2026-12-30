// Art einer Bilddatei aus ihren ersten Bytes (Maria Arkadieff, 2026-12-30: „ja“ zur nächtlichen Prüfung des
// Fotospeichers). Der Speicher prüft nur die Angabe beim Hochladen, und die lässt sich frei setzen. Ohne Netz und
// ohne Importe, getestet in tests/bildart.test.ts. Genutzt von `fotos-aufraeumen`.

export type BildArt = 'jpeg' | 'png' | 'webp' | 'gif' | 'heic' | 'avif';

/** Marken im ftyp-Kasten, die iPhone, Android und Browser für HEIC, HEIF und AVIF schreiben */
const HEIC = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);
const AVIF = new Set(['avif', 'avis']);

/** `null`: keine der Bildarten, die die App hochlädt. 32 Bytes reichen. */
export function bildArt(b: Uint8Array): BildArt | null {
  const ascii = (von: number, bis: number) => String.fromCharCode(...b.subarray(von, bis));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (b.length >= 6 && (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a')) return 'gif';
  if (b.length >= 12 && ascii(4, 8) === 'ftyp') {
    // Hauptmarke, dazu die kompatiblen Marken bis Byte 32
    const marken = [ascii(8, 12)];
    for (let i = 16; i + 4 <= Math.min(b.length, 32); i += 4) marken.push(ascii(i, i + 4));
    if (marken.some((m) => AVIF.has(m))) return 'avif';
    if (marken.some((m) => HEIC.has(m))) return 'heic';
  }
  return null;
}

/** Erste Bytes als Hex für die Meldung, damit man ohne Download sieht, was es ist */
export const kopfHex = (b: Uint8Array) => Array.from(b.subarray(0, 12), (x) => x.toString(16).padStart(2, '0')).join('');
