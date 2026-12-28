import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { sendMessage } from './chat';
import { EVENT_PLACE_CATEGORY, MESSAGE_CATEGORY, REMINDER_CATEGORY, REMINDER_PLACE_CATEGORY, googleMapsUrl, pushAccount, pushPlace, pushTarget, quietInOpenApp } from './pushTarget';
import { markReminderDone } from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Push in der Android-App über den Expo-Push-Dienst (Daria, 2026-11-16, Branch `push-android`). Die Edge Function
 * `push` schickt an `exp.host`, Expo leitet über Firebase Cloud Messaging weiter. Dafür braucht Expo den FCM-V1-Schlüssel
 * des Firebase-Projekts (`npx eas-cli credentials`) und die App `google-services.json` (app.json, android).
 */

/** Seite, die gerade offen ist (src/app/_layout.tsx meldet sie bei jedem Wechsel) */
let openPath = '';
export function setOpenPath(path: string): void {
  openPath = path;
}

// Mitteilungen auch zeigen, wenn die App offen ist, außer Nachrichten, solange ein Chat offen ist (quietInOpenApp)
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const url = (notification.request.content.data as { url?: string } | undefined)?.url;
    const show = !quietInOpenApp(url, openPath);
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
  },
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

/**
 * Profilbild in Nachrichten-Mitteilungen (Maria, 2026-12-22), nur iPhone: Die Notification Service Extension
 * (`@pierrecapo/expo-notification-service-extension`, app.json) liest aus dieser Zuordnung, wo Absender:in und Bild in
 * der Nachricht stehen. Expo legt `data` unter `body` ab. Die Edge Function `push` setzt beides bei der Art `messages`.
 * Android hat dafür keinen Weg ohne eigenen nativen Code und zeigt weiter das App-Symbol.
 */
if (Platform.OS === 'ios') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nse = require('@pierrecapo/expo-notification-service-extension') as typeof import('@pierrecapo/expo-notification-service-extension');
    nse.configureNotificationExtension({
      senderIdKey: 'body.senderId',
      avatarUrlKey: 'body.senderAvatar',
      conversationIdKey: 'body.senderId',
    });
  } catch {
    // Build ohne Erweiterung: Mitteilungen bleiben, wie sie sind
  }
}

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

/** Expo-Token dieses Geräts, nur wenn Mitteilungen erlaubt sind (sonst fragt nichts und es gibt keinen Eintrag) */
export async function nativePushToken(): Promise<string | null> {
  if (!Device.isDevice || (await Notifications.getPermissionsAsync()).status !== 'granted') return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId: projectId() }).catch(() => null))?.data ?? null;
}

export async function disableNativePush(): Promise<void> {
  const token = (await Notifications.getExpoPushTokenAsync({ projectId: projectId() }).catch(() => null))?.data;
  if (token) await supabase.rpc('remove_push_subscription', { p_endpoint: token });
}

/**
 * Knöpfe in der Mitteilung (Maria, 2026-12-22: „Bin gerade dabei, abhaken“). Die Edge Function `push` setzt die
 * Kategorie nach src/data/pushTarget.ts, die App legt hier fest, welche Knöpfe dazu erscheinen.
 * - iPhone: Die Knöpfe wirken, ohne die App zu öffnen. iOS weckt sie dafür kurz im Hintergrund.
 * - Android: Ein Knopf öffnet die App. Ohne `expo-task-manager` (eigener Hintergrund-Task) erreicht ein Knopf eine
 *   beendete App sonst gar nicht, und der Haken ginge still verloren.
 * Im Web zeigen Chrome, Edge und Firefox die Knöpfe mit Ort (public/sw.js), Safari kann `actions` nicht.
 */
const IN_BACKGROUND = Platform.OS === 'ios';
const ACTION_DONE = 'erledigt';
const ACTION_LATER = 'spaeter';
const ACTION_REPLY = 'antworten';
const ACTION_MAPS = 'karte';
const ACTION_SHOW = 'zeigen';
const LATER_SECONDS = 60 * 60;

async function registerCategories(): Promise<void> {
  const options = { opensAppToForeground: !IN_BACKGROUND };
  // Google Maps und der Termin öffnen etwas, das geht nur im Vordergrund
  const front = { opensAppToForeground: true };
  const done = { identifier: ACTION_DONE, buttonTitle: t('Erledigt'), options };
  const later = { identifier: ACTION_LATER, buttonTitle: t('In einer Stunde'), options };
  const maps = { identifier: ACTION_MAPS, buttonTitle: t('In Google Maps öffnen'), options: front };
  await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY, [done, later]);
  await Notifications.setNotificationCategoryAsync(REMINDER_PLACE_CATEGORY, [done, later, maps]);
  await Notifications.setNotificationCategoryAsync(EVENT_PLACE_CATEGORY, [
    { identifier: ACTION_SHOW, buttonTitle: t('Termin anzeigen'), options: front },
    maps,
  ]);
  await Notifications.setNotificationCategoryAsync(MESSAGE_CATEGORY, [
    {
      identifier: ACTION_REPLY,
      buttonTitle: t('Antworten'),
      textInput: { submitButtonTitle: t('Senden'), placeholder: t('Nachricht') },
      options,
    },
  ]);
}

/** Knopf ausführen. Gibt false zurück, wenn es nicht ging: Dann öffnet die Mitteilung ihre Seite wie beim Tippen. */
async function runAction(response: Notifications.NotificationResponse, url: string): Promise<boolean> {
  // „In Google Maps öffnen“ braucht kein Konto; „Termin anzeigen“ öffnet den Link wie ein Tippen (Rückgabe false)
  if (response.actionIdentifier === ACTION_MAPS) {
    const place = pushPlace(url);
    if (!place) return false;
    await Linking.openURL(googleMapsUrl(place));
    await Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => undefined);
    return true;
  }
  const target = pushTarget(url);
  if (!target) return false;
  const me = (await supabase.auth.getSession()).data.session?.user.id;
  // Mitteilung für ein anderes Konto auf diesem Gerät: Erst muss die App dorthin wechseln (Link mit `?konto=`)
  const account = pushAccount(url);
  if (!me || (account && account !== me)) return false;
  const request = response.notification.request;
  if (target.kind === 'reminder' && response.actionIdentifier === ACTION_DONE) {
    if (!(await markReminderDone(target.id))) return false;
  } else if (target.kind === 'reminder' && response.actionIdentifier === ACTION_LATER) {
    const { title, body, data } = request.content;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: title ?? '',
        body: body ?? '',
        data: data ?? { url },
        categoryIdentifier: pushPlace(url) ? REMINDER_PLACE_CATEGORY : REMINDER_CATEGORY,
        sound: REMINDER_SOUND,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: LATER_SECONDS,
        channelId: REMINDER_CHANNEL,
      },
    });
  } else if (target.kind === 'chat' && response.actionIdentifier === ACTION_REPLY) {
    const text = response.userText?.trim();
    if (!text) return true;
    await sendMessage(me, target.otherId, text, true);
  } else return false;
  await Notifications.dismissNotificationAsync(request.identifier).catch(() => undefined);
  return true;
}

/**
 * Tippen auf eine Mitteilung öffnet die Seite aus `data.url`, ein Knopf führt seine Aktion aus. Auch die Antwort, mit
 * der die App gestartet wurde, kommt hier an (iOS startet die App für einen Knopf im Hintergrund). Gibt die Funktion
 * zum Abmelden zurück.
 */
export function onPushOpen(open: (url: string) => void): () => void {
  registerCategories().catch(() => undefined);
  const handled = new Set<string>();
  const handle = (response: Notifications.NotificationResponse) => {
    const key = `${response.notification.request.identifier}:${response.actionIdentifier}`;
    if (handled.has(key)) return;
    handled.add(key);
    Notifications.clearLastNotificationResponse();
    const url = (response.notification.request.content.data as { url?: string } | undefined)?.url;
    if (!url) return;
    if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) return open(url);
    runAction(response, url)
      .catch(() => false)
      .then((done) => {
        if (!done) open(url);
      });
  };
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  const last = Notifications.getLastNotificationResponse();
  if (last) handle(last);
  return () => sub.remove();
}

/** Im Web miaut die offene App selbst (pushNative.ts); hier kommt der Ton mit der Mitteilung. */
export const onReminderPush = (_play: () => void): (() => void) => () => undefined;
