import { Asset } from 'expo-asset';

import type { StartFilmVideoProps } from './StartFilmVideo';

/**
 * Startfilm im Browser als schlichtes <video> wie PlayingVideo.web.tsx: expo-video setzt dort keine Größe (der Film
 * stand in voller Pixelgröße oben links) und spielte in Chromium nicht an. Stumm, damit der Browser ihn von selbst startet.
 */
export function StartFilmVideo({ source, onFirstFrame, onEnd, onError }: StartFilmVideoProps) {
  // Adresse der Datei im Web-Export wie bei den Schriften (lib/webFonts.ts)
  const src = Asset.fromModule(source).uri;
  return (
    <video
      src={src}
      autoPlay
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      onPlaying={onFirstFrame}
      onEnded={onEnd}
      onError={onError}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
    />
  );
}
