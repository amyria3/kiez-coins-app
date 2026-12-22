import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { supabase } from '../lib/supabase';

/**
 * Push in der Android-App über den Expo-Push-Dienst (Daria, 2026-11-16, Branch `push-android`). Die Edge Function
 * `push` schickt an `exp.host`, Expo leitet über Firebase Cloud Messaging weiter. Dafür braucht Expo den FCM-V1-Schlüssel
 * des Firebase-Projekts (`npx eas-cli credentials`) und die App `google-services.json` (app.json, android).
 */

// Mitteilungen auch zeigen, wenn die App offen ist
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/**
 * Erinnerungen und Termine miauen (Maria, 2026-12-21: „Ich möchte auch, dass sie miauen“). Der Laut ist die
 * Erinnerung des Katers („Miau – mrrp“) aus Darias Aufnahmen, laut, denn als Mitteilung muss er neben anderen Tönen
 * bestehen, und mit 0,75 s Stille davor: erst die Mitteilung, dann der Kater (scripts/katerlaute.py). Die Datei liegt über das Plugin `expo-notifications` (app.json, `sounds`) im App-Bündel, also erst ab
 * dem nächsten Store-Build. Die Edge Function `push` nennt Ton und Kanal für die Art `reminders`.
 * - iPhone: `sound` in der Nachricht. Kennt die App die Datei nicht (älterer Build), spielt iOS den Standardton.
 * - Android: Der Ton gehört zum Kanal und lässt sich danach nicht mehr ändern, darum ein eigener Kanal. Die Person
 *   kann ihn in den Systemeinstellungen leiser stellen oder abschalten, ohne die übrigen Mitteilungen zu berühren.
 */
export const REMINDER_CHANNEL = 'erinnerungen';
export const REMINDER_SOUND = 'kater_erinnerung.wav';

async function createChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'KiezCoins',
    // AndroidImportance.DEFAULT; der Import-Linter kennt das Enum aus expo-notifications nicht
    importance: 3,
  });
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
    name: 'Erinnerungen und Termine',
    // AndroidImportance.HIGH: erscheint oben als Banner, wie ein Wecker
    importance: 4,
    sound: REMINDER_SOUND,
  });
}
// Bei jedem Start, auch für Geräte, die schon vor dem Kanal angemeldet waren. Mehrfaches Anlegen ändert nichts.
// Ein Kanal ohne Tondatei bliebe für immer stumm; das kann nicht passieren, denn `sounds` in app.json ändert den
// Fingerabdruck (runtimeVersion), und dieser Code erreicht per Update nur Builds, die die Datei schon haben.
createChannels().catch(() => undefined);

const projectId = () =>
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;

export async function nativePushOn(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return false;
  const { data } = await supabase.from('push_subscriptions').select('id').eq('kind', 'expo').limit(1);
  return !!data?.length;
}

export async function nativePushDenied(): Promise<boolean> {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  return status === 'denied' && !canAskAgain;
}

/** Hat die Person dem System schon erlaubt, Mitteilungen zu zeigen? Dann geht das Anmelden ohne Frage. */
export async function nativePushAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).status === 'granted';
}

/** Gerät anmelden: Erlaubnis fragen, Expo-Token holen, speichern. Gibt false zurück, wenn es nicht erlaubt ist. */
export async function enableNativePush(): Promise<boolean> {
  if (!Device.isDevice) throw new Error('Push geht nur auf einem echten Gerät.');
  await createChannels();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId: projectId() })).data;
  const { error } = await supabase.rpc('save_push_subscription', { p_kind: 'expo', p_endpoint: token, p_p256dh: null, p_auth: null });
  if (error) throw error;
  return true;
}

export async function disableNativePush(): Promise<void> {
  const token = (await Notifications.getExpoPushTokenAsync({ projectId: projectId() }).catch(() => null))?.data;
  if (token) await supabase.rpc('remove_push_subscription', { p_endpoint: token });
}

/** Tippen auf eine Mitteilung öffnet die Seite aus `data.url`. Gibt die Funktion zum Abmelden zurück. */
export function onPushOpen(open: (url: string) => void): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const url = (response.notification.request.content.data as { url?: string } | undefined)?.url;
    if (url) open(url);
  });
  return () => sub.remove();
}

/** Im Web miaut die offene App selbst (pushNative.ts); hier kommt der Ton mit der Mitteilung. */
export const onReminderPush = (_play: () => void): (() => void) => () => undefined;
