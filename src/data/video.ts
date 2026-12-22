/**
 * Videos in Posts (Maria Arkadieff, 2026-12-22): bis zu zwei Videos je Post, je höchstens 120 Sekunden, als Slides wie
 * die Fotos. Das Video liegt nur 7 Tage bei KiezCoins (Cloudflare R2, Eimer `kiezcoins-videos`, Löschregel 7 Tage;
 * Maria, 2026-11-22: „sie müssen bei uns nicht ewig gespeichert werden“). Danach zeigt der Slide sein Standbild.
 *
 * Das Standbild ist ein gewöhnliches Foto an der Stelle des Slides (`image_path` oder `extra_image_paths`). Welche
 * Stelle ein Video hat, steht in `challenges.videos` (Migration 20261222000600_videos). In der App hängt das Video an
 * der Bildquelle des Standbilds, so laufen Entwürfe, Formulare und Galerien ohne eigene Liste mit.
 */
import type { ImageSource } from './types';

export const MAX_VIDEOS = 2;
export const MAX_VIDEO_SECONDS = 120;
/** Grenze je Datei: Telegram nimmt von Bots höchstens 50 MB an */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const VIDEO_DAYS = 7;

/**
 * Video zu einem Slide. Vor dem Hochladen: `uri` der Datei auf dem Gerät. Danach: `key` im Speicher, `until` (Ende der
 * 7 Tage) und `post` (id des Posts, für den Link zum Abspielen).
 */
export type VideoRef = { uri?: string; type?: string; key?: string; until?: string; post?: string; duration?: number };

/** Eintrag in `challenges.videos`: Stelle des Slides (0 = erstes Foto) und Datei im Speicher */
export type VideoRow = { slot: number; key: string; until: string };

export function videoOf(source: ImageSource | undefined | null): VideoRef | undefined {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return undefined;
  return (source as { video?: VideoRef }).video;
}

/** Standbild mit angehängtem Video */
export const withVideo = (poster: ImageSource, video: VideoRef): ImageSource => ({ ...(poster as object), video }) as ImageSource;

/** Läuft das Video noch? Auf dem Gerät gewählte immer, hochgeladene bis zum Ende der 7 Tage. */
export const videoPlayable = (video: VideoRef | undefined, now = Date.now()) =>
  !!video && (!!video.uri || (!!video.key && !!video.until && Date.parse(video.until) > now));

/** Zahl der Videos unter den Slides */
export const countVideos = (sources: (ImageSource | undefined)[]) => sources.filter((s) => !!videoOf(s)).length;

/** Gültige Einträge aus der Datenbank, nach Stelle */
export function parseVideoRows(value: unknown): VideoRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const row = v as Partial<VideoRow> | null;
    return row && typeof row.slot === 'number' && typeof row.key === 'string' && typeof row.until === 'string'
      ? [{ slot: row.slot, key: row.key, until: row.until }]
      : [];
  });
}

/** Standbild ohne Video, z. B. für eine Kopie des Posts */
export function posterOf(source: ImageSource): ImageSource {
  if (!videoOf(source)) return source;
  const { video: _video, ...poster } = source as { video?: VideoRef };
  return poster as ImageSource;
}

/** Gewählte Videos als Parameter einer Adresse (Erstellen-Blatt → Schritt 2): Stelle, Datei, Typ, Länge */
export function videoParam(slides: (ImageSource | undefined)[]): string | undefined {
  const list = slides.flatMap((source, slot) => {
    const video = videoOf(source);
    return video?.uri ? [{ slot, uri: video.uri, type: video.type, duration: video.duration }] : [];
  });
  return list.length ? JSON.stringify(list) : undefined;
}

/** Gegenstück zu `videoParam`: hängt die Videos wieder an die Standbilder */
export function withVideoParam<T extends ImageSource | undefined>(slides: T[], param: string | undefined): T[] {
  if (!param) return slides;
  try {
    const list = JSON.parse(param) as { slot?: number; uri?: string; type?: string; duration?: number }[];
    return slides.map((source, slot) => {
      const video = Array.isArray(list) ? list.find((v) => v?.slot === slot && typeof v.uri === 'string') : undefined;
      return source && video ? (withVideo(source, { uri: video.uri, type: video.type, duration: video.duration }) as T) : source;
    });
  } catch {
    return slides;
  }
}
