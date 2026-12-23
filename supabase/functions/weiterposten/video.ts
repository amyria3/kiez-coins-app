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

// ---------- Rahmen um Videos (Maria Arkadieff, 2026-12-23) ----------
// Eingebrannt vom Workflow `.github/workflows/video-rahmen.yml` mit ffmpeg; die Edge Function hat dafür zu wenig
// Rechenzeit. Sie zeichnet den Rahmen (rahmen.ts, frameVideo) und postet weiter, sobald das Video fertig ist.

/** Breite jeder Folie, wie bei Fotos (rahmen.ts) */
const FRAME_WIDTH = 1080;

/** Kopf bei Videos kleiner als bei Fotos (Maria, 2026-12-23: „kann kleiner sein als bei den Bildern“, Vorschau mit 75 %: „Gut!“) */
export const VIDEO_HEAD_SCALE = 0.75;

/**
 * Maße des Rahmens um ein Video: ganze Folie W × H, Fenster für das Video bei (x, y) mit w × h, Kopfzeile ab `top`,
 * darunter `foot` Rand (mit Logo, wenn ohne Namen). Alles gerade (H.264).
 */
export type VideoFrame = { W: number; H: number; x: number; y: number; w: number; h: number; top: number; foot: number };

const even = (n: number) => 2 * Math.round(n / 2);

/**
 * Maße für ein Video von `vw` × `vh` (so, wie es abgespielt wird): Rand wie bei Fotos, Kopf auf 75 %, unten der Rand.
 * Die Folie wächst mit dem Video mit, höchstens bis 9:16 (Maria, 2026-12-23); ein höheres Video wird dann schmaler.
 * Mit `reel` ist die Folie genau 9:16 (Maria Arkadieff, 2026-12-23: „ja“ auf „Soll die Folie für Instagram-Reels genau
 * 9:16 werden?“): Instagram und Facebook zeigen Reels immer so, eine niedrigere Folie bekam oben und unten graue
 * Streifen. Kopf, Video und Rand stehen dann zusammen in der Mitte, darüber und darunter Papier, wie bei Fotos.
 */
export function videoFrameSize(vw: number, vh: number, withHead: boolean, footLogo: boolean, reel = false): VideoFrame {
  const W = FRAME_WIDTH;
  const side = Math.round(W * 0.06);
  const inner = W - 2 * side;
  const headH = even(withHead ? W * 0.17 * VIDEO_HEAD_SCALE : side);
  const footH = even(footLogo ? W * 0.15 * VIDEO_HEAD_SCALE : side);
  const maxH = even((W * 16) / 9);
  // Seitenrand gerade, das Fenster also links und rechts gleich weit vom Rand
  let x = even((W - inner) / 2);
  let w = W - 2 * x;
  let h = even((w * vh) / vw);
  if (headH + h + footH > maxH) {
    h = maxH - headH - footH;
    x = even((W - (h * vw) / vh) / 2);
    w = W - 2 * x;
  }
  const top = reel ? even((maxH - (headH + h + footH)) / 2) : 0;
  return { W, H: reel ? maxH : headH + h + footH, x, y: top + headH, w, h, top, foot: footH };
}

/** Gerahmtes Video in R2 (`-reel`: Fassung in genau 9:16 für Instagram und Facebook): eigener Ordner, damit es nicht zu den Grenzen der Person zählt. Die Löschregel des Eimers gilt auch hier. */
export const framedKey = (key: string, reel = false) => `rahmen/${key.replace(/\.[^./]+$/, '')}${reel ? '-reel' : ''}.mp4`;

/** Plattformen, die das erste Video als Reel zeigen, immer in 9:16 (Instagram, Facebook) */
export const REEL_PLATFORMS = ['instagram', 'facebook'];

/**
 * Welche gerahmten Fassungen der Workflow für die wartenden Plattformen baut: die mitwachsende Folie für jedes Video,
 * wenn eine Plattform ohne Reel wartet; die 9:16-Folie nur für das erste Video, wenn Instagram oder Facebook warten.
 */
export function framingsNeeded(slots: number[], platforms: string[]): { slot: number; plain: boolean; reel: boolean }[] {
  const plain = platforms.some((p) => !REEL_PLATFORMS.includes(p));
  const reel = platforms.some((p) => REEL_PLATFORMS.includes(p));
  const first = Math.min(...slots);
  return slots
    .map((slot) => ({ slot, plain, reel: reel && slot === first }))
    .filter((f) => f.plain || f.reel);
}

/**
 * Wartende Weiterposts stehen in `crosspost_posts` als 'running' mit diesem Vermerk statt eines Fehlers: Logo ja/nein,
 * exklusives Schaufenster (Link in die App) und Zeitpunkt. Nach 30 Minuten ohne Rückmeldung darf es neu losgehen.
 */
export type Waiting = { watermark: boolean; showcase: string | null; at: number };
export const WAITING_STALE_MS = 30 * 60 * 1000;
export const waitingMark = (w: Waiting) => `rahmen|w=${w.watermark ? 1 : 0}|s=${w.showcase ?? ''}|t=${w.at}`;
export function parseWaiting(error: string | null | undefined): Waiting | null {
  const m = /^rahmen\|w=([01])\|s=([0-9a-f-]*)\|t=(\d+)$/.exec(error ?? '');
  return m ? { watermark: m[1] === '1', showcase: m[2] || null, at: Number(m[3]) } : null;
}
