/**
 * Standbild eines gewählten Videos (Videos in Posts, Maria Arkadieff, 2026-12-22): das Bild nach einer halben Sekunde,
 * als JPEG-Datei. Es steht im Slide, bis das Video spielt, und bleibt nach den 7 Tagen.
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { createVideoPlayer } from 'expo-video';

export async function videoPoster(uri: string, duration?: number): Promise<{ uri: string; width: number; height: number }> {
  const player = createVideoPlayer(uri);
  try {
    // Ganz am Anfang ist ein Video oft schwarz
    const at = Math.min(0.5, Math.max(0, (duration ?? 1) / 2));
    const [frame] = await player.generateThumbnailsAsync(at);
    const image = await ImageManipulator.manipulate(frame).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
    return { uri: saved.uri, width: saved.width, height: saved.height };
  } finally {
    player.release();
  }
}
