import { useEffect, useRef } from 'react';
import { Asset } from 'expo-asset';

import type { StartFilmVideoProps } from './StartFilmVideo';

/**
 * Startfilm im Browser als schlichtes <video> wie PlayingVideo.web.tsx: expo-video setzt dort keine Größe (der Film
 * stand in voller Pixelgröße oben links) und spielte in Chromium nicht an.
 *
 * Safari startete ihn nicht von selbst (Maria Arkadieff, 2026-12-28: „Auf Safari musste ich die Startanimation extra
 * starten“): React setzt `muted` nur als Eigenschaft, nicht als Attribut im HTML, und Safari lässt ohne das Attribut
 * kein automatisches Abspielen zu. Darum hier stumm per Attribut und Eigenschaft, dann selbst `play()`. Lehnt der
 * Browser trotzdem ab (Stromsparmodus am iPhone), gilt der Film als gescheitert: Dann steht das Standbild bzw. gleich
 * die App da statt eines Films mit Startknopf.
 */
export function StartFilmVideo({ source, onFirstFrame, onEnd, onError }: StartFilmVideoProps) {
  // Adresse der Datei im Web-Export wie bei den Schriften (packages/ui/theme/fonts.ts)
  const src = Asset.fromModule(source).uri;
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.play().catch((e: unknown) => {
      // Nur die Absage des Browsers zählt; ein Abbruch durch Überspringen oder Wegräumen nicht
      if ((e as { name?: string })?.name === 'NotAllowedError') onError();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <video
      ref={ref}
      src={src}
      autoPlay
      muted
      playsInline
      preload="auto"
      controls={false}
      disablePictureInPicture
      onPlaying={onFirstFrame}
      onEnded={onEnd}
      onError={onError}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
    />
  );
}
