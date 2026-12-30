import { Platform } from 'react-native';

import { SUPABASE_URL, supabase } from '@kiezcoins/daten/lib/supabase';
import { readAccounts } from '../lib/accountVault';
import { getLanguage } from '@kiezcoins/sprache/texts';
import {
  disableNativePush,
  enableNativePush,
  nativePushAllowed,
  nativePushDenied,
  nativePushOn,
  nativePushToken,
} from './pushNative';

/**
 * Push-Nachrichten (Daria, 2026-11-16, Migration 20261116000300_push, Edge Function `push`).
 * Web-App: Web-Push über den Service Worker `public/sw.js`. Auf dem iPhone geht das nur in der Web-App auf dem
 * Home-Bildschirm (ab iOS 16.4). Android-App: Expo-Push (`src/data/pushNative.native.ts`).
 * Die Datenbank entscheidet, wer wann etwas bekommt (`queue_push`), die App meldet nur Geräte an und ab.
 */

export type PushCategory =
  | 'messages'
  | 'comments'
  | 'likes'
  | 'challenges'
  | 'groups'
  | 'friends'
  | 'showcase'
  | 'mentions'
  | 'reminders'
  | 'kater'
  // Unter-Schalter von „Erinnerungen und Termine“ (Migration 20261230003000_kalender_mitteilungen)
  | 'sharedCalendars'
  | 'moderation'
  | 'crosspost'
  | 'news'
  // Unter-Schalter von „Nachrichten“ (Maria, 2026-12-23, Migration 20261223000400_push_chat_vorschau): wie die
  // Mitteilung aussieht, nicht ob sie kommt
  | 'messagePreview'
  | 'messageAvatar';
export type PushSettings = Record<PushCategory, boolean>;

/**
 * Stand auf diesem Gerät:
 * - `on`: angemeldet, Nachrichten kommen an
 * - `off`: möglich, aber nicht angemeldet
 * - `denied`: im Browser oder System verboten
 * - `install`: iPhone im Browser, geht erst in der Web-App auf dem Home-Bildschirm
 * - `unsupported`: Browser kann kein Web-Push
 */
export type PushState = 'on' | 'off' | 'denied' | 'install' | 'unsupported';

const isIos = () => typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () => {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
};
const webPushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  return existing ?? navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export async function pushState(): Promise<PushState> {
  if (Platform.OS !== 'web') return (await nativePushOn()) ? 'on' : (await nativePushDenied()) ? 'denied' : 'off';
  if (!webPushSupported()) return isIos() && !isStandalone() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub || Notification.permission !== 'granted') return 'off';
  // Mehrere Konten auf einem Gerät (2026-11-30): Das Abo des Browsers gilt für alle, „an“ ist es nur für ein Konto
  // mit eigener Zeile. Die Zugriffsregel zeigt nur eigene Zeilen.
  const { data, error } = await supabase.from('push_subscriptions').select('id').eq('endpoint', sub.endpoint).limit(1);
  return error || data?.length ? 'on' : 'off';
}

const toKey = (base64url: string) => {
  const raw = atob(base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/**
 * Ist die Erlaubnis des Systems schon erteilt? Dann meldet `enablePush` das Gerät an, ohne dass das System fragt, und
 * eine Einladung ist überflüssig (z. B. nach dem Abmelden oder auf einem zweiten Konto).
 */
export async function pushAllowed(): Promise<boolean> {
  if (Platform.OS !== 'web') return nativePushAllowed();
  return webPushSupported() && Notification.permission === 'granted';
}

/**
 * Dieses Gerät anmelden. Muss direkt aus einem Tippen kommen, sonst zeigt Safari die Frage nach der Erlaubnis nicht.
 * Gibt den neuen Stand zurück.
 */
export async function enablePush(): Promise<PushState> {
  if (Platform.OS !== 'web') {
    if (!(await enableNativePush())) return pushState();
    await savePushLanguage();
    return 'on';
  }
  if (!webPushSupported()) return pushState();
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/push`);
  const { publicKey } = (await res.json()) as { publicKey?: string | null };
  if (!publicKey) throw new Error('Push ist auf dem Server noch nicht eingerichtet.');
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
  const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
  const { error } = await supabase.rpc('save_push_subscription', {
    p_kind: 'web',
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh ?? null,
    p_auth: json.keys?.auth ?? null,
  });
  if (error) throw error;
  await savePushLanguage();
  return 'on';
}

/**
 * Sprache der App für Mitteilungen auf diesem Gerät (Maria, 2026-12-23: „Jede Mitteilung kommt in der Sprache der
 * Person“; Migration 20261223000800_push_sprache). Die Edge Function `push` übersetzt danach. Ohne Eintrag für Push
 * oder vor der Migration tut der Aufruf nichts.
 */
export async function savePushLanguage(lang: string = getLanguage()): Promise<void> {
  try {
    let endpoint: string | null = null;
    if (Platform.OS !== 'web') endpoint = await nativePushToken();
    else if (webPushSupported()) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      endpoint = (await reg?.pushManager.getSubscription())?.endpoint ?? null;
    }
    if (endpoint) await supabase.rpc('set_push_language', { p_endpoint: endpoint, p_lang: lang });
  } catch {
    // ohne Netz: beim nächsten Start
  }
}

/** Dieses Gerät abmelden */
export async function disablePush(): Promise<PushState> {
  if (Platform.OS !== 'web') {
    await disableNativePush();
    return pushState();
  }
  if (!webPushSupported()) return pushState();
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.rpc('remove_push_subscription', { p_endpoint: sub.endpoint });
    // Das Abo des Browsers bleibt, solange ein anderes Konto auf diesem Gerät es nutzt (2026-11-30)
    if ((await readAccounts()).length <= 1) await sub.unsubscribe().catch(() => undefined);
  }
  return pushState();
}

/**
 * Beim Abmelden eines Kontos: Seine Zeile für dieses Gerät entfernen, damit seine Nachrichten nicht mehr hier ankommen.
 * Andere Konten auf dem Gerät behalten ihre. Ohne Verbindung bleibt die Zeile; der Server räumt sie weg, sobald der
 * Push-Dienst das Gerät als abgemeldet meldet.
 */
export async function leavePushOnThisDevice(): Promise<void> {
  try {
    if (Platform.OS !== 'web') {
      await disableNativePush();
      return;
    }
    if (!webPushSupported()) return;
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await supabase.rpc('remove_push_subscription', { p_endpoint: sub.endpoint });
  } catch {
    // Abmelden geht trotzdem weiter
  }
}

const COLUMNS: Record<PushCategory, string> = {
  messages: 'push_messages',
  // Migration 20261220000200_push_kommentare
  comments: 'push_comments',
  // Migration 20261222000200_push_luecken
  likes: 'push_likes',
  groups: 'push_groups',
  challenges: 'push_challenges',
  friends: 'push_friends',
  showcase: 'push_showcase',
  // Migration 20261129000100_erwaehnungen
  mentions: 'push_mentions',
  // Migration 20261221000100_push_erinnerungen
  reminders: 'push_reminders',
  // Migration 20261223000100_kater_schubser: kein eigener Kanal, die Schubser laufen als Erinnerungen
  kater: 'push_kater',
  // Migration 20261230003000_kalender_mitteilungen: kein eigener Kanal, läuft als Erinnerungen
  sharedCalendars: 'push_shared_calendars',
  // Migration 20261222000900_push_moderation_weiterposten
  moderation: 'push_moderation',
  crosspost: 'push_crosspost',
  // Migration 20261223000200_neuigkeiten
  news: 'push_news',
  // Migration 20261223000400_push_chat_vorschau
  messagePreview: 'push_message_preview',
  messageAvatar: 'push_message_avatar',
};
/**
 * Ab Werk (Maria, 2026-12-23, Migration 20261223000500_push_standard): an, was jemanden direkt betrifft oder angefragt
 * ist; aus, was nur nebenbei passiert. Gleich mit den Spalten-Standards, damit die Seite vor dem Laden nichts anderes zeigt.
 */
export const PUSH_DEFAULTS: PushSettings = {
  messages: true,
  messagePreview: false,
  messageAvatar: true,
  comments: false,
  mentions: false,
  reminders: true,
  kater: true,
  sharedCalendars: true,
  likes: false,
  challenges: false,
  groups: false,
  friends: true,
  showcase: true,
  crosspost: false,
  moderation: true,
  news: true,
};

/** Schalter je Art. `null` bei einem Fehler. */
export async function loadPushSettings(userId: string): Promise<PushSettings | null> {
  // Alle Spalten: Eine Migration, die noch nicht eingespielt ist, lässt nur ihren Schalter auf „an“, statt alle zu verlieren
  const { data, error } = await supabase.from('profile_settings').select('*').eq('user_id', userId).maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as Record<string, boolean>;
  return Object.fromEntries(Object.entries(COLUMNS).map(([k, col]) => [k, typeof row[col] === 'boolean' ? row[col] : PUSH_DEFAULTS[k as PushCategory]])) as PushSettings;
}

/** Gibt den Fehler zurück, wenn nicht gespeichert ist, sonst null */
export async function savePushSetting(userId: string, category: PushCategory, on: boolean): Promise<unknown> {
  const { error } = await supabase.from('profile_settings').update({ [COLUMNS[category]]: on }).eq('user_id', userId);
  return error;
}

/**
 * Zeitzone des Geräts am Konto (Migration 20261221000100_push_erinnerungen): Der Server verschickt Erinnerungen und
 * Termine zur Ortszeit der Person. Unbekannte Zonen leert die Datenbank, dann gilt Europe/Berlin.
 */
export async function saveTimeZone(userId: string): Promise<void> {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone) return;
    // Nur schreiben, wenn sie sich geändert hat (neq allein trifft eine leere Spalte nicht)
    await supabase
      .from('profile_settings')
      .update({ time_zone: zone })
      .eq('user_id', userId)
      .or(`time_zone.is.null,time_zone.neq."${zone}"`);
  } catch {
    // ohne Netz: beim nächsten Start
  }
}
