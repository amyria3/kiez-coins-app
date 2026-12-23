import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Bildgröße in der Post-Ansicht am Desktop (Maria, 2026-12-23): Der Regler über dem Foto stellt sie ein, die Wahl gilt
 * für alle Posts und bleibt auf dem Gerät gespeichert, wie das Aussehen beim Weiterposten. 0 = kleinstes Foto,
 * 1 = so groß, wie es ins Fenster passt. Ohne gespeicherte Wahl öffnet sich der Post wie bisher (Foto neben dem Text).
 */
const PHOTO_SIZE_KEY = 'post_photo_size_v1';

export async function loadPhotoSize(): Promise<number | undefined> {
  try {
    const raw = await AsyncStorage.getItem(PHOTO_SIZE_KEY);
    const saved = Number(raw);
    return raw !== null && Number.isFinite(saved) ? Math.min(1, Math.max(0, saved)) : undefined;
  } catch {
    return undefined;
  }
}

export function savePhotoSize(value: number) {
  AsyncStorage.setItem(PHOTO_SIZE_KEY, String(Math.round(value * 1000) / 1000)).catch(() => undefined);
}
