import AsyncStorage from '@react-native-async-storage/async-storage';

import { wasOnboarded } from './onboarding';

/**
 * Einladung in einen gemeinsamen Kalender, die vor der Anmeldung geöffnet wurde (2026-12-30). Nach der Anmeldung geht
 * es damit zuerst zu „Kalender beitreten“, der Beitritt läuft dort von selbst. „Kalender verbinden“ (Onboarding,
 * Schritt 2) folgt danach beim ersten Öffnen des Kalenders, wie sonst auch. Wie `pendingInvite.ts` in KiezCoins, mit
 * eigenem Schlüssel, damit sich die beiden Apps im selben Browser nicht gegenseitig die Einladung nehmen.
 */
const KEY = 'kalender_pending_invite';

export async function rememberCalendarInvite(code: string): Promise<void> {
  await AsyncStorage.setItem(KEY, code).catch(() => undefined);
}

export async function takeCalendarInvite(): Promise<string | null> {
  const code = await AsyncStorage.getItem(KEY).catch(() => null);
  if (code) await AsyncStorage.removeItem(KEY).catch(() => undefined);
  return code;
}

/** Ziel nach der Anmeldung: eine gemerkte Einladung, sonst „Kalender verbinden“ beim ersten Mal, sonst der Tag */
export async function homeAfterSignIn(userId: string | undefined): Promise<string> {
  const code = await takeCalendarInvite();
  if (code) return `/beitreten?code=${encodeURIComponent(code)}&beitreten=1`;
  return userId && (await wasOnboarded(userId)) ? '/' : '/verbinden';
}
