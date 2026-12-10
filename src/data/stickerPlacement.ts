/**
 * Eigene Sticker auf dem Foto eines Posts (Maria Arkadieff, 2026-12-10). Reine Funktionen ohne React Native, getestet
 * in tests/stickerPlacement.test.ts.
 *
 * Ein Sticker ist eine Ebene über dem Foto wie der Text auf dem Foto (`PhotoText`): Das Foto bleibt unverändert,
 * gespeichert sind Datei und Lage. Lage als Anteil der Fläche, damit er auf Handy und Desktop an derselben Stelle sitzt:
 * `x`, `y` Mitte (0 bis 1), `s` Seitenlänge als Anteil der kürzeren Seite des Fotos, `r` Drehung in Grad.
 */
export type PlacedSticker = { path: string; x: number; y: number; s: number; r: number };

/** Höchstens so viele Sticker auf einem Foto (Datenbank: 12, Migration 20261210000100) */
export const MAX_STICKERS_ON_PHOTO = 12;
/** Kleinste und größte Breite: noch greifbar am Handy, nie größer als gut die Hälfte des Fotos */
export const STICKER_MIN = 0.1;
export const STICKER_MAX = 0.6;
/** Neuer Sticker: mittelgroß, leicht schief wie von Hand geklebt */
export const STICKER_START = 0.3;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number, digits = 3) => Math.round(v * 10 ** digits) / 10 ** digits;

/** Drehung in den Bereich -180 bis 180 */
export const normalizeAngle = (deg: number) => {
  const r = ((((deg + 180) % 360) + 360) % 360) - 180;
  return r === -180 ? 180 : r;
};

/** Werte in den erlaubten Bereich bringen und runden, wie die Datenbank sie annimmt */
export function cleanSticker(s: PlacedSticker): PlacedSticker {
  return {
    path: s.path,
    x: round(clamp(s.x, 0, 1)),
    y: round(clamp(s.y, 0, 1)),
    s: round(clamp(s.s, STICKER_MIN, STICKER_MAX)),
    r: round(normalizeAngle(s.r), 1),
  };
}

/**
 * Neuer Sticker in der Mitte, leicht versetzt, wenn dort schon einer klebt. `seed` (0 bis 1) bestimmt die Schräge,
 * damit kein Sticker gerade sitzt und keiner genau gleich wie der vorige.
 */
export function newSticker(path: string, placed: PlacedSticker[], seed: number): PlacedSticker {
  const offset = (placed.length % 5) * 0.06;
  return cleanSticker({ path, x: 0.5 + offset, y: 0.45 + offset, s: STICKER_START, r: (seed - 0.5) * 24 });
}

/** Sticker aus Datenbank oder Adresse lesen. Ungültige Einträge fallen weg, höchstens `MAX_STICKERS_ON_PHOTO`. */
export function parseStickers(value: unknown): PlacedSticker[] {
  let list = value;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (s): s is PlacedSticker =>
        !!s &&
        typeof s === 'object' &&
        typeof (s as PlacedSticker).path === 'string' &&
        (s as PlacedSticker).path.length > 0 &&
        ['x', 'y', 's', 'r'].every((k) => Number.isFinite((s as Record<string, unknown>)[k])),
    )
    .slice(0, MAX_STICKERS_ON_PHOTO)
    .map(cleanSticker);
}

/**
 * Ziehen am Griff unten rechts: Abstand zur Mitte bestimmt die Größe, der Winkel die Drehung. `start` ist der
 * Sticker beim Anfassen, `from` und `to` die Lage des Fingers relativ zur Mitte des Stickers in Pixeln.
 */
export function resizeAndTurn(
  start: PlacedSticker,
  from: { x: number; y: number },
  to: { x: number; y: number },
): PlacedSticker {
  const d0 = Math.hypot(from.x, from.y) || 1;
  const d1 = Math.hypot(to.x, to.y);
  const a0 = (Math.atan2(from.y, from.x) * 180) / Math.PI;
  const a1 = (Math.atan2(to.y, to.x) * 180) / Math.PI;
  return cleanSticker({ ...start, s: start.s * (d1 / d0), r: start.r + (a1 - a0) });
}

/** Für die Datenbank: leere Liste heißt keine Sticker (`null`) */
export const stickersField = (list: PlacedSticker[] | undefined) =>
  list?.length ? list.slice(0, MAX_STICKERS_ON_PHOTO).map(cleanSticker) : null;

/** Dateiname im eigenen Ordner, wie die Datenbank ihn erwartet (`<user-id>/<name>.png`) */
export const newStickerPath = (userId: string, now = Date.now(), random = Math.random()) =>
  `${userId}/${now.toString(36)}-${Math.floor(random * 36 ** 6).toString(36)}.png`;
