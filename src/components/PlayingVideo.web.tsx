type Props = { url: string; contentFit: 'cover' | 'contain' };

// Im Browser ein schlichtes <video>: expo-video legt dort das Video in einen Audio-Graphen und setzt keine Größe,
// Firefox spielte die Datei so nicht ab (Daria, 2026-12-22). Der Link kommt signiert von Cloudflare R2.
export function PlayingVideo({ url, contentFit }: Props) {
  return (
    <video
      src={url}
      controls
      autoPlay
      playsInline
      preload="auto"
      controlsList="nodownload"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: contentFit }}
    />
  );
}
