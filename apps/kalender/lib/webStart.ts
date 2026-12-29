import { Platform } from 'react-native';

/**
 * Start im Browser wie KiezCoins (public/start.js), für den Kalender als Modul, weil er die Startseite von Expo nimmt
 * (Prüfung 2026-12-29):
 * - Nach dem Neuladen wegen eines neuen Stands (Fehlerseite, `_v`) den Merker aus der Adresse nehmen, damit niemand
 *   die Adresse so teilt. Liest der Router die Adresse schon vorher, nimmt app/_layout.tsx ihn aus den Parametern.
 * - Safari kennt `requestIdleCallback` nicht; Expo Router ruft es an einer Stelle ohne Prüfung auf.
 */
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_v')) {
      url.searchParams.delete('_v');
      window.history.replaceState(window.history.state, '', url.toString());
    }
  } catch {}
  const w = window as unknown as { requestIdleCallback?: unknown; cancelIdleCallback?: unknown };
  if (!w.requestIdleCallback) {
    w.requestIdleCallback = (cb: (d: { didTimeout: boolean; timeRemaining: () => number }) => void) => setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 0 }), 1);
    w.cancelIdleCallback = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
  }
}
