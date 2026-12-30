import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * Bedient jemand mit Maus oder Trackpad (Browser, `(hover: hover) and (pointer: fine)`)? Dann gelten die Aktionen
 * vom Desktop auch im schmalen Fenster: Stift und ••• beim Darüberfahren, kein Wischen (Maria Arkadieff, 2026-12-30:
 * „Das Layout von sehr schmal in Web und iPhone ist dasselbe - doch die Funktionalität nicht. Hier fehlen Icons und
 * Hover-Aktionen“). Das Layout richtet sich weiter nach der Breite, die Bedienung nach dem Zeigegerät.
 */
const QUERY = '(hover: hover) and (pointer: fine)';

const media = () => (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null);

const subscribe = (listener: () => void) => {
  const m = media();
  if (!m) return () => {};
  m.addEventListener('change', listener);
  return () => m.removeEventListener('change', listener);
};

export const hasMouse = () => !!media()?.matches;

export function useMouse(): boolean {
  return useSyncExternalStore(subscribe, hasMouse, () => false);
}
