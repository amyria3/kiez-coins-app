import { AppState, Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { authStorage } from './authStorage';
import { NoSocket, PRESENTATION, presentationAuthStorage, presentationFetch } from './presentation';
import { KALENDER_PRESENTATION, kalenderFetch } from './presentationKalender';
import { clearOffline, offlineFetch, setOfflineSession } from './offline';

// Supabase-Projekt „KiezCoins Data“. URL und Publishable Key sind öffentlich und dürfen in die App;
// geschützt werden die Daten über Row Level Security. Für ein anderes Projekt in `.env.local` setzen:
// EXPO_PUBLIC_SUPABASE_URL und EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://aqxzxpxrshizlaqyjplw.supabase.co';
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0';

/** Basis-URL des Projekts, z. B. für Edge Functions mit eigenem Link (Kalender-Abo) */
export const SUPABASE_URL = supabaseUrl;

const projectRef = new URL(supabaseUrl).hostname.split('.')[0];

export const supabase = createClient(
  supabaseUrl,
  supabaseKey,
  PRESENTATION
    ? {
        // Vorführmodus (presentation.ts): Antworten aus der Datei des Beispielcafés, im Kalender aus einer kleinen
        // Datenbank im Arbeitsspeicher (presentationKalender.ts). Nichts geht an Supabase.
        auth: { storage: presentationAuthStorage(`sb-${projectRef}-auth-token`), autoRefreshToken: false, persistSession: true, detectSessionInUrl: false },
        global: { fetch: KALENDER_PRESENTATION ? kalenderFetch : presentationFetch },
        realtime: { transport: NoSocket as never },
      }
    : {
        auth: {
          // Sitzung bleibt auf dem Gerät gespeichert, man bleibt also nach dem Neustart angemeldet.
          // In der App im geschützten Speicher des Geräts, im Web im Browser (src/lib/authStorage*.ts).
          storage: authStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
        // Ohne Netz oder Server: letzter Stand vom Gerät, Eingaben warten und gehen später raus (offline/core.ts)
        global: { fetch: offlineFetch },
      },
);

if (!PRESENTATION) {
  setOfflineSession(async () => {
    const { data } = await supabase.auth.getSession();
    const s = data.session;
    return s ? { user: s.user.id, token: s.access_token } : null;
  });
  // Abmelden löscht den Stand und die wartenden Eingaben dieser Person vom Gerät (Maria, 29.12.2026: private Einträge)
  let signedIn: string | null = null;
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' && signedIn) void clearOffline(signedIn);
    signedIn = session?.user.id ?? null;
  });
}

// Token nur erneuern, solange die App im Vordergrund ist (Empfehlung von Supabase für React Native).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/**
 * Zweiter Client nur für den Kontowechsel (src/lib/accountVault.ts): erneuert die gespeicherte Sitzung eines anderen
 * Kontos, ohne die aktive anzufassen. Schlägt die Erneuerung fehl (Passwort anderswo geändert, Konto abgemeldet), bleibt
 * man im aktuellen Konto angemeldet. Ohne eigenen Speicher, ohne automatische Erneuerung.
 */
let switchClient: ReturnType<typeof createClient> | null = null;
export async function refreshStoredSession(refreshToken: string) {
  switchClient ??= createClient(supabaseUrl, supabaseKey, {
    auth: { storageKey: 'kiezcoins-kontowechsel', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return switchClient.auth.refreshSession({ refresh_token: refreshToken });
}
