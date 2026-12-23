import { useAuth } from '../../data/auth';
import { useFeature } from '../../data/unlock';
import { countVideos, MAX_VIDEOS } from '../../data/video';
import type { ImageSource } from '../../data/types';

/**
 * Wo im Formular ein Video gewählt werden darf (Videos in Posts, Maria Arkadieff, 2026-12-22): höchstens zwei je Post.
 * `main`: erstes Foto (ein Video dort darf immer ersetzt werden), `more`: eine weitere Kachel.
 * Testkonten wählen keine Videos (2026-12-23): Sie lassen sich ohne Mail beliebig anlegen, und jedes Video kostet
 * Speicher. Die Edge Function `videos` lehnt sie ebenfalls ab.
 */
export function useVideoSlots(photo: ImageSource | undefined, extras: ImageSource[]) {
  const { isTest } = useAuth();
  const on = useFeature('videos') && !isTest;
  return { main: on && countVideos(extras) < MAX_VIDEOS, more: on && countVideos([photo, ...extras]) < MAX_VIDEOS };
}
