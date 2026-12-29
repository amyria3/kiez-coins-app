/**
 * Eingebettete Angaben aus MP4- und MOV-Videos entfernen, bevor sie hochgehen (Maria Arkadieff, 2026-12-09: kein Foto
 * soll seine Herkunft verraten; ein Video verrät dasselbe). iPhones schreiben den Ort der Aufnahme, Gerät, Software
 * und Aufnahmezeit in die Datei: in `moov/udta` (z. B. `©xyz`), `moov/meta` (Apple-Schlüssel wie
 * `com.apple.quicktime.location.ISO6709`) und in die Zeitfelder von `mvhd`, `tkhd` und `mdhd`.
 *
 * Ohne Neuschreiben der Datei: Die Kästen mit Angaben werden zu `free` umbenannt und ihr Inhalt mit Nullen
 * überschrieben, die Zeitfelder genullt. Größen und Positionen bleiben gleich, also stimmen alle Verweise auf die
 * Bilddaten weiter, und das Video spielt wie vorher. Ändert den Puffer an Ort und Stelle. Andere Formate (WebM)
 * bleiben unverändert. Gibt die Zahl der geleerten Kästen und Zeitfelder zurück.
 */

/** Kästen, in denen Spuren und Medien stecken; nur in diese steigt die Suche hinab */
const CONTAINERS = new Set(['moov', 'trak', 'mdia']);
/** Kästen mit Angaben zur Aufnahme, nicht zum Abspielen nötig */
const METADATA = new Set(['udta', 'meta', 'uuid']);
/** Kästen mit Erstell- und Änderungszeit */
const TIMES = new Set(['mvhd', 'tkhd', 'mdhd']);

type Box = { type: string; start: number; header: number; end: number };

function boxes(view: DataView, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = view.getUint32(at);
    const type = String.fromCharCode(view.getUint8(at + 4), view.getUint8(at + 5), view.getUint8(at + 6), view.getUint8(at + 7));
    let header = 8;
    if (size === 1) {
      if (at + 16 > to) break;
      size = Number(view.getBigUint64(at + 8));
      header = 16;
    } else if (size === 0) size = to - at;
    if (size < header || at + size > to) break;
    out.push({ type, start: at, header, end: at + size });
    at += size;
  }
  return out;
}

export function isoVideo(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  const type = String.fromCharCode(view.getUint8(4), view.getUint8(5), view.getUint8(6), view.getUint8(7));
  return type === 'ftyp' || type === 'moov' || type === 'wide' || type === 'mdat' || type === 'free';
}

export function stripVideoMetadata(buffer: ArrayBuffer): number {
  if (!isoVideo(buffer)) return 0;
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let cleared = 0;
  const walk = (from: number, to: number, depth: number) => {
    for (const box of boxes(view, from, to)) {
      // In `moov` und den Spuren alle drei, auf oberster Ebene `meta` und `uuid` (XMP neben `moov`)
      const metadata = depth > 0 ? METADATA.has(box.type) : box.type === 'meta' || box.type === 'uuid';
      if (metadata) {
        bytes.set([0x66, 0x72, 0x65, 0x65], box.start + 4); // „free“
        bytes.fill(0, box.start + box.header, box.end);
        cleared += 1;
      } else if (TIMES.has(box.type) && box.end - box.start >= box.header + 4) {
        const version = view.getUint8(box.start + box.header);
        const length = version === 1 ? 16 : 8;
        const at = box.start + box.header + 4;
        if (at + length <= box.end) {
          bytes.fill(0, at, at + length);
          cleared += 1;
        }
      } else if (CONTAINERS.has(box.type)) {
        walk(box.start + box.header, box.end, depth + 1);
      }
    }
  };
  walk(0, buffer.byteLength, 0);
  return cleared;
}
