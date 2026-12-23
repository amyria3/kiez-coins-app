// Hilfen für Videos beim Weiterposten (Migration 20261222000600_videos), ohne Abhängigkeiten, damit `tests/` sie prüfen
// kann. BlueSky, Mastodon und Telegram bekommen die Datei selbst, Instagram und Facebook holen sie über eine Adresse.

/** Dateiart aus der Endung des Schlüssels in R2 (`videos_ok` lässt nur mp4, mov und webm zu) */
export function videoType(key: string): string {
  const ext = key.split('.').pop()?.toLowerCase();
  return ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4';
}

/**
 * Bildmaße eines MP4- oder MOV-Videos aus dem Kopf der Bildspur (`tkhd`), so wie das Video gezeigt wird: Ist es um
 * 90 oder 270 Grad gedreht (Hochformat vom iPhone), sind Breite und Höhe getauscht. Ohne lesbare Bildspur undefined.
 */
export function videoSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = findTkhd(view, 0, bytes.byteLength, 0);
  return found;
}

/** Container, in denen `tkhd` stecken kann: moov › trak › tkhd */
const CONTAINERS = new Set(['moov', 'trak']);

function findTkhd(view: DataView, start: number, end: number, depth: number): { width: number; height: number } | undefined {
  let pos = start;
  while (pos + 8 <= end) {
    let size = view.getUint32(pos);
    const type = String.fromCharCode(view.getUint8(pos + 4), view.getUint8(pos + 5), view.getUint8(pos + 6), view.getUint8(pos + 7));
    let header = 8;
    if (size === 1) {
      if (pos + 16 > end) return undefined;
      size = Number(view.getBigUint64(pos + 8));
      header = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < header || pos + size > end) return undefined;
    if (type === 'tkhd') {
      const size2d = readTkhd(view, pos + header, pos + size);
      // Tonspuren haben Breite und Höhe 0: weitersuchen
      if (size2d) return size2d;
    } else if (CONTAINERS.has(type) && depth < 3) {
      const inner = findTkhd(view, pos + header, pos + size, depth + 1);
      if (inner) return inner;
    }
    pos += size;
  }
  return undefined;
}

function readTkhd(view: DataView, start: number, end: number): { width: number; height: number } | undefined {
  const version = view.getUint8(start);
  // Version, Flags, Zeiten, Spur, Reserve, Dauer, Reserve, Ebene, Gruppe, Lautstärke, Reserve, dann Matrix und Maße
  const matrix = start + 4 + (version === 1 ? 8 + 8 + 4 + 4 + 8 : 4 + 4 + 4 + 4 + 4) + 8 + 2 + 2 + 2 + 2;
  if (matrix + 36 + 8 > end) return undefined;
  const width = Math.round(view.getUint32(matrix + 36) / 65536);
  const height = Math.round(view.getUint32(matrix + 40) / 65536);
  if (!width || !height) return undefined;
  // Matrix a b / c d (16.16): b ≠ 0 heißt um 90 oder 270 Grad gedreht
  const turned = view.getInt32(matrix + 4) !== 0;
  return turned ? { width: height, height: width } : { width, height };
}
