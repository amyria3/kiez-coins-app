import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { appsFor, dayTimesChanged, heldBlocks, KEY_DAY, KEY_VIEW, KEY_WAKE, type DetoxView, type Held, type WakeKey } from '@kiezcoins/ui/lib/detoxKalender';

/** Was in der App-Gruppe steht und wer es schreibt: packages/ui/lib/detoxKalender.ts */
type Native = { setDayTimes(start: string, end: string): boolean; read?(key: string): string | null };

// Fehlt in Builds vor dem 31.12.2026, auf Android und im Browser: dann sieht Detox nur seine eigenen Zeiten.
// `read` fehlt in Build 7: Lesen kommt mit dem nächsten nativen Build.
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('DetoxShare') : null;

const DETOX_URL = 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/detox';
// Öffentlich (Supabase Publishable Key)
const DETOX_KEY = 'sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0';

function read<T>(key: string): T | null {
  try {
    const raw = native?.read?.(key);
    return raw ? ((JSON.parse(raw) as T[])[0] ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Tagesbeginn und Feierabend an KiezCoins Digital Detox geben (App-Gruppe, bleibt auf dem Gerät). Haben sie sich
 * geändert, weckt der Kalender Detox über den Server, damit es die Sperrzeiten ohne Öffnen neu anmeldet.
 */
export function shareDayTimes(times: { start: string; end: string }): void {
  try {
    const before = native?.read ? read<{ start: string; end: string }>(KEY_DAY) : null;
    native?.setDayTimes(times.start, times.end);
    if (native?.read && dayTimesChanged(before, times)) wakeDetox();
  } catch {
    // Ohne App-Gruppe bleibt Detox bei seinen eigenen Zeiten
  }
}

/** Stille Mitteilung an Detox auf diesem iPhone. Ohne Detox, Netz oder Push-Adresse passiert nichts. */
function wakeDetox(): void {
  const wake = read<WakeKey>(KEY_WAKE);
  if (!wake) return;
  fetch(DETOX_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: DETOX_KEY },
    body: JSON.stringify({ aktion: 'wecken', geraet: wake.device, schluessel: wake.key }),
  }).catch(() => {});
}

/** Gehaltene Sperrzeiten aus Detox, für „geschafft“ im Tag und in Stats (Maria Arkadieff, 2026-12-29) */
export function loadHeld(): Held[] {
  return heldBlocks(read<DetoxView>(KEY_VIEW), (key) => read<number>(key));
}

/** Anzahl der Apps rechts in den Zeilen „Bis Feierabend“ und „Ab Feierabend“ in „Dein Tag“ */
export function detoxApps(): { untilEvening: number; fromEvening: number } {
  const view = read<DetoxView>(KEY_VIEW);
  return { untilEvening: appsFor(view, 'untilEvening'), fromEvening: appsFor(view, 'fromEvening') };
}
