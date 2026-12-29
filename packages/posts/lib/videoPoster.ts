/**
 * Standbild eines gewählten Videos im Browser (Videos in Posts, Maria Arkadieff, 2026-12-22): das Bild nach einer
 * halben Sekunde, über ein Canvas als JPEG (blob:-Adresse, kurz genug für Parameter einer Adresse). Gegenstück für die App: `videoPoster.native.ts`.
 */
export function videoPoster(uri: string, duration?: number): Promise<{ uri: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    const fail = () => reject(new Error('Standbild nicht lesbar'));
    video.onerror = fail;
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(0.5, Math.max(0, (duration ?? video.duration ?? 1) / 2));
    };
    video.onseeked = () => {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context || !canvas.width) return fail();
      context.drawImage(video, 0, 0);
      canvas.toBlob(
        (blob) => (blob ? resolve({ uri: URL.createObjectURL(blob), width: canvas.width, height: canvas.height }) : fail()),
        'image/jpeg',
        0.85,
      );
      video.removeAttribute('src');
      video.load();
    };
    video.src = uri;
  });
}
