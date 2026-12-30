import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

import type { Point } from './travel';

// Aktueller Standort für „Von hier schätzen“ im geöffneten Termin (Maria Arkadieff, 2026-12-29: mit einem Antippen
// sehen, wie lange der Weg vom aktuellen Standort dauert). Nur auf Antippen gefragt, nie gespeichert und nie
// verschickt: Die Schätzung rechnet das Gerät selbst (`estimateMinutes`).
//
// `expo-location` wird hier nur geladen, wenn das native Modul im Build steckt. Im Kalender-Build für das iPhone fehlt
// es bis zum nächsten Build; ein fester Import brächte die App dort beim Start zum Absturz (29.12.2026).

/** Ob dieses Gerät einen Standort liefern kann; ohne das native Modul fehlt der Knopf */
export function canAskHere(): boolean {
  if (Platform.OS === 'web') return typeof navigator !== 'undefined' && !!navigator.geolocation;
  return !!requireOptionalNativeModule('ExpoLocation');
}

export type HereResult = { point: Point } | { error: 'denied' | 'unavailable' };

/** Fragt einmal nach dem Standort, grob genau (etwa 100 m reichen für die Schätzung) */
export async function hereNow(): Promise<HereResult> {
  if (Platform.OS === 'web') return hereWeb();
  if (!canAskHere()) return { error: 'unavailable' };
  try {
    const Location = await import('expo-location');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { error: 'denied' };
    const last = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000, requiredAccuracy: 500 });
    const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { point: { latitude: pos.coords.latitude, longitude: pos.coords.longitude } };
  } catch {
    return { error: 'unavailable' };
  }
}

function hereWeb(): Promise<HereResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve({ error: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ point: { latitude: pos.coords.latitude, longitude: pos.coords.longitude } }),
      // 1 = PERMISSION_DENIED
      (err) => resolve({ error: err.code === 1 ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: false, maximumAge: 2 * 60 * 1000, timeout: 15000 },
    );
  });
}
