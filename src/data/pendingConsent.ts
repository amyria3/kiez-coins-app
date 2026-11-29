import AsyncStorage from '@react-native-async-storage/async-storage';

// Zustimmung für eine KI (OAuth, Daria, 2026-11-29), die vor der Anmeldung geöffnet wurde. Nach der Anmeldung
// geht es mit der gemerkten authorization_id zurück auf /oauth/consent (homeAfterOnboarding in pendingInvite.ts).
// Eine Anfrage gilt bei Supabase 10 Minuten; ältere Einträge verfallen hier ebenso.

const KEY = 'pending_oauth_consent';
const MAX_AGE_MS = 10 * 60 * 1000;

export async function rememberConsent(authorizationId: string) {
  await AsyncStorage.setItem(KEY, JSON.stringify({ id: authorizationId, at: Date.now() })).catch(() => undefined);
}

/** Liest die gemerkte Anfrage und löscht sie. Abgelaufene Anfragen gibt es als null. */
export async function takeConsent(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!raw) return null;
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
  try {
    const { id, at } = JSON.parse(raw) as { id?: unknown; at?: unknown };
    return typeof id === 'string' && typeof at === 'number' && Date.now() - at < MAX_AGE_MS ? id : null;
  } catch {
    return null;
  }
}
