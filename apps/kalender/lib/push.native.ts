import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { markReminderDone } from '@kiezcoins/daten/data/reminders';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Mitteilungen in der Kalender-App (2026-12-28, Umzug in den Kalender). Erinnerungen, Tagesplan und Termine kommen
 * hierher, sobald das Gerät angemeldet ist, und nicht mehr an KiezCoins (supabase/functions/push/geraete.ts). Die
 * Function schickt Links in der Form des Kalenders (`/neu?id=…`, `/neu?gruppe=…`, `/?tag=…`) und dieselben Kategorien
 * wie an KiezCoins, also dieselben Knöpfe: „Erledigt“, „In einer Stunde“, „In Google Maps öffnen“, „Termin anzeigen“.
 *
 * Angemeldet wird mit `save_push_subscription(…, 'kalender')` (Migration 20261229000300). Fehlt die Migration, meldet
 * sich der Kalender nicht an: Mit der alten Fassung zählte er als KiezCoins, und jede Mitteilung käme doppelt.
 */
const REMINDER_CHANNEL = 'erinnerungen';
const REMINDER_SOUND = 'kater_erinnerung.wav';
const ACTION_DONE = 'erledigt';
const ACTION_LATER = 'spaeter';
const ACTION_MAPS = 'karte';
const ACTION_SHOW = 'zeigen';
const LATER_SECONDS = 60 * 60;
const IN_BACKGROUND = Platform.OS === 'ios';

export const calendarPushSupported = true;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function createChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', { name: 'KiezCoins Calendar', importance: 3 });
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, { name: 'Erinnerungen und Termine', importance: 4, sound: REMINDER_SOUND });
}
createChannels().catch(() => undefined);

const projectId = () =>
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;

async function token(): Promise<string | null> {
  if (!Device.isDevice || !projectId()) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId: projectId() }).catch(() => null))?.data ?? null;
}

export async function calendarPushOn(): Promise<boolean> {
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return false;
  const mine = await token();
  if (!mine) return false;
  const { data } = await supabase.from('push_subscriptions').select('id').eq('endpoint', mine).limit(1);
  return !!data?.length;
}

/** Erlaubnis fragen, Token holen, als Kalender anmelden. `false`, wenn es nicht erlaubt ist oder nicht geht. */
export async function enableCalendarPush(): Promise<boolean> {
  await createChannels();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  const mine = await token();
  if (!mine) return false;
  const { error } = await supabase.rpc('save_push_subscription', { p_kind: 'expo', p_endpoint: mine, p_p256dh: null, p_auth: null, p_app: 'kalender' });
  if (error) throw error;
  return true;
}

export async function disableCalendarPush(): Promise<void> {
  const mine = await token();
  if (mine) await supabase.rpc('remove_push_subscription', { p_endpoint: mine });
}

async function registerCategories(): Promise<void> {
  const options = { opensAppToForeground: !IN_BACKGROUND };
  const front = { opensAppToForeground: true };
  const done = { identifier: ACTION_DONE, buttonTitle: t('Erledigt'), options };
  const later = { identifier: ACTION_LATER, buttonTitle: t('In einer Stunde'), options };
  const maps = { identifier: ACTION_MAPS, buttonTitle: t('In Google Maps öffnen'), options: front };
  await Notifications.setNotificationCategoryAsync('erinnerung', [done, later]);
  await Notifications.setNotificationCategoryAsync('erinnerung-ort', [done, later, maps]);
  await Notifications.setNotificationCategoryAsync('termin-ort', [{ identifier: ACTION_SHOW, buttonTitle: t('Termin anzeigen'), options: front }, maps]);
}

const param = (url: string, key: string) => new URLSearchParams(url.split('?')[1] ?? '').get(key);

/** Knopf ausführen; `false`: öffnen wie beim Tippen */
async function runAction(response: Notifications.NotificationResponse, url: string): Promise<boolean> {
  const request = response.notification.request;
  if (response.actionIdentifier === ACTION_MAPS) {
    const place = param(url, 'ort');
    if (!place) return false;
    await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`);
  } else if (response.actionIdentifier === ACTION_DONE || response.actionIdentifier === ACTION_LATER) {
    const id = url.startsWith('/neu') ? param(url, 'id') : null;
    const me = (await supabase.auth.getSession()).data.session?.user.id;
    const account = param(url, 'konto');
    if (!id || !me || (account && account !== me)) return false;
    if (response.actionIdentifier === ACTION_DONE) {
      if (!(await markReminderDone(id))) return false;
    } else {
      const { title, body, data, categoryIdentifier } = request.content;
      await Notifications.scheduleNotificationAsync({
        content: { title: title ?? '', body: body ?? '', data: data ?? { url }, categoryIdentifier: categoryIdentifier ?? 'erinnerung', sound: REMINDER_SOUND },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: LATER_SECONDS, channelId: REMINDER_CHANNEL },
      });
    }
  } else return false;
  await Notifications.dismissNotificationAsync(request.identifier).catch(() => undefined);
  return true;
}

/** Tippen öffnet die Seite aus `data.url`, ein Knopf führt seine Aktion aus; auch die Antwort, mit der die App startete */
export function onCalendarPushOpen(open: (url: string) => void): () => void {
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
