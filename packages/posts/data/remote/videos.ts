/**
 * Videos hochladen und abspielen (Migration 20261222000600_videos, Edge Function `videos`). Die Datei geht direkt von
 * der App zu Cloudflare R2; die Funktion gibt nur die signierten Adressen heraus.
 */
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../types';
import { videoOf, type VideoRef, type VideoRow } from '../video';
import { stripVideoMetadata } from '../../lib/videoMetadata';
import { ShownError } from '@kiezcoins/daten/lib/errors';
import { antwortVon, grenzeAus, grenzeText } from '@kiezcoins/daten/lib/grenze';

/** Typ aus der Dateiendung, falls die Auswahl keinen liefert */
const typeOf = (video: VideoRef) =>
  video.type?.startsWith('video/')
    ? video.type
    : /\.mov$/i.test(video.uri ?? '')
      ? 'video/quicktime'
      : /\.webm$/i.test(video.uri ?? '')
        ? 'video/webm'
        : 'video/mp4';

/** Lädt ein gewähltes Video hoch und gibt Name und Ende der 7 Tage zurück */
async function uploadVideo(video: VideoRef): Promise<{ key: string; until: string }> {
  if (!video.uri) throw new Error('Video ohne Datei');
  const type = typeOf(video);
  // fetch + arrayBuffer liest lokale Dateien (file://) in der App und blob:-Adressen im Browser. Die Größe geht mit:
  // Die Edge Function legt sie im Link fest, Cloudflare nimmt dann nur genau diese Datei an (höchstens MAX_VIDEO_BYTES).
  const body = await (await fetch(video.uri)).arrayBuffer();
  // Ort, Gerät und Aufnahmezeit aus der Datei nehmen, wie bei Fotos (`toJpeg`); Größe und Bild bleiben gleich
  stripVideoMetadata(body);
  const { data, error } = await supabase.functions.invoke('videos', { body: { action: 'upload', type, size: body.byteLength } });
  if (error || !data?.url) {
    // Liegt bei uns, nicht am Netz der Person (Daria, 2026-12-02): kein Rat zum Wiederholen
    const detail = await antwortVon(error, data as { error?: string } | null);
    // Aufrufgrenze (2026-12-28): sagen, wann es weitergeht
    const halt = grenzeAus(detail);
    if (halt) throw new ShownError(grenzeText(halt, { selbst: t('Du hast gerade sehr viele Videos hochgeladen.'), wieder: (n) => t('Du kannst {n, plural, one {in einer Minute} other {in # Minuten}} wieder Videos hochladen.', { n }) }));
    // Grenze je Person in 24 Stunden (Edge Function `videos`, UPLOADS_PER_DAY): passt zur Tagesgrenze der Posts
    if (detail?.error === 'limit') throw new ShownError(t('Für heute ist die Höchstzahl an Videos erreicht. Morgen kannst Du wieder Videos hochladen.'));
    const reason = detail?.error === 'not_configured' ? t('Der Videospeicher ist noch nicht eingerichtet.') : (error?.message ?? '');
    throw new ShownError(`${t('Das Video ließ sich nicht hochladen. Das liegt bei uns, nicht an Dir.')} ${reason}`.trim());
  }
  const put = await fetch(data.url as string, { method: 'PUT', headers: { 'Content-Type': type }, body });
  if (!put.ok) throw new ShownError(`${t('Das Video ließ sich nicht hochladen. Das liegt bei uns, nicht an Dir.')} ${put.status}`);
  return { key: data.key as string, until: data.until as string };
}

/**
 * Einträge für `challenges.videos` aus den Slides (Stelle 0 = erstes Foto). Neue Videos werden hochgeladen, schon
 * hochgeladene behalten Namen und Frist. `undefined`, wenn keine Slides übergeben wurden.
 */
export async function videoRows(slides: (ImageSource | undefined)[] | undefined): Promise<VideoRow[] | undefined> {
  if (!slides) return undefined;
  const rows = await Promise.all(
    slides.map(async (source, slot): Promise<VideoRow | null> => {
      const video = videoOf(source);
      if (!video) return null;
      if (video.key && video.until) return { slot, key: video.key, until: video.until };
      return { slot, ...(await uploadVideo(video)) };
    }),
  );
  return rows.filter((r): r is VideoRow => !!r);
}

const playUrls = new Map<string, { url: string; until: number }>();
/** Links gelten 6 Stunden, die App holt nach 5 Stunden neue */
const PLAY_MS = 5 * 60 * 60 * 1000;

/** Link zum Abspielen eines hochgeladenen Videos, null ohne Leserecht oder nach den 7 Tagen. Bei Aufrufgrenze ShownError. */
export async function videoPlayUrl(video: VideoRef): Promise<string | null> {
  if (video.uri) return video.uri;
  if (!video.key || !video.post) return null;
  const hit = playUrls.get(video.key);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase.functions.invoke('videos', { body: { action: 'play', challengeId: video.post } });
  if (error || !data?.urls) {
    // Aufrufgrenze (2026-12-28): Der Satz, wann es weitergeht, statt „liegt bei uns“
    const halt = grenzeAus(await antwortVon(error, data as object | null));
    if (halt) throw new ShownError(grenzeText(halt, { selbst: t('Von Deinem Internetanschluss wurden gerade sehr viele Videos abgespielt.'), wieder: (n) => t('Du kannst das Video {n, plural, one {in einer Minute} other {in # Minuten}} wieder abspielen.', { n }) }));
    return null;
  }
  for (const [key, url] of Object.entries(data.urls as Record<string, string>)) playUrls.set(key, { url, until: Date.now() + PLAY_MS });
  return playUrls.get(video.key)?.url ?? null;
}
