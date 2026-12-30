import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { BellSticker } from './BellSticker';
import { FloatingConversation, type ConversationItem } from './FloatingConversation';

import { useAuth } from '../data/auth';
import { enablePush, pushAllowed, pushState, savePushLanguage, saveTimeZone } from '../data/push';
import { useStore } from '../data/store';
import { getLanguage, t, useTexts } from '@kiezcoins/sprache/texts';
import { useHintTurn } from '../data/hintTurn';

/** Je Konto und Gerät einmal: danach entscheidet die Person unter Dein Konto › Benachrichtigungen */
const askedKey = (userId: string) => `push-auto-asked:${userId}`;

/**
 * Push-Nachrichten sind von selbst an (Maria, 2026-12-20: „Dann müssen wir automatisch bei allen Benachrichtigungen
 * einschalten“). In der Datenbank sind alle Schalter ab Werk an; es fehlte nur, dass das Gerät sich anmeldet, und die
 * App fragte nirgends danach (der Schritt im Onboarding ist seit 28.10.2026 ausgeblendet).
 *
 * - Ist die Erlaubnis des Systems schon erteilt, meldet die App das Gerät still an.
 * - Sonst lädt sie einmal dazu ein (Maria, 2026-12-22: „wir sollten unbedingt dazu einladen, Benachrichtigungen
 *   einzuschalten“, mit einem Glocken-Sticker wie auf kiezcoins.de): eine Konversation mit „Ja, einschalten“, erst
 *   dieses Tippen löst die Frage des Systems aus. Bis 2026-12-22 fragten iPhone und Android beim ersten Start sofort
 *   ohne Erklärung; iOS fragt aber nur ein einziges Mal, ein „Nicht erlauben“ dort ist endgültig. Die Einladung davor
 *   ist der übliche Weg (Apple, Human Interface Guidelines), damit die eine Frage nicht ins Leere geht. Browser fragen
 *   ohnehin nur nach einem Tippen (Safari zeigt die Frage sonst gar nicht).
 * - Alle Arten (Nachrichten, Kommentare …) sind in der Datenbank ab Werk an; die Einladung schaltet also alles ein.
 *
 * Nur, wenn der Hauptschalter `push` an ist (wer ihn ausgeschaltet hat, wird nicht gefragt), und je Konto und Gerät
 * höchstens einmal. Nicht während Onboarding und Tour und nicht auf der Seite Benachrichtigungen.
 */
export function PushAutoOn() {
  const { session } = useAuth();
  const { mode, profile, currentUserId } = useStore();
  const pathname = usePathname();
  const [offer, setOffer] = useState(false);
  // Ergebnis des letzten Dialogs und wie oft gefragt wurde
  const [result, setResult] = useState<'on' | 'retry' | 'denied' | null>(null);
  const [tries, setTries] = useState(0);
  // Auf der Seite Benachrichtigungen selbst stehen die Schalter schon da
  const blocked =
    pathname.startsWith('/onboarding') || pathname.startsWith('/tour') || pathname.startsWith('/account/notifications');
  const ready = mode === 'live' && !!session && !!currentUserId && profile.push && profile.onboarded && !blocked;

  // Ortszeit für Erinnerungen und Termine (Maria, 2026-12-21): einmal je Start und Konto, auch ohne Push auf diesem Gerät
  const live = mode === 'live' && !!session && !!currentUserId;
  useEffect(() => {
    if (live && currentUserId) saveTimeZone(currentUserId);
  }, [live, currentUserId]);

  // Sprache für Mitteilungen auf diesem Gerät (Maria, 2026-12-23): je Start und Konto und bei jedem Sprachwechsel
  useTexts();
  const lang = getLanguage();
  useEffect(() => {
    if (live && currentUserId) savePushLanguage(lang);
  }, [live, currentUserId, lang]);

  useEffect(() => {
    if (!ready || !currentUserId) return;
    let active = true;
    (async () => {
      try {
        if (await AsyncStorage.getItem(askedKey(currentUserId))) return;
        if ((await pushState()) !== 'off' || !active) return;
        if (!(await pushAllowed())) {
          if (active) setOffer(true);
          return;
        }
        await AsyncStorage.setItem(askedKey(currentUserId), '1');
        await enablePush();
      } catch {
        // kein Netz oder kein echtes Gerät: beim nächsten Start
      }
    })();
    return () => {
      active = false;
    };
  }, [ready, currentUserId]);

  // Immer nur ein Hinweis zur Zeit (src/data/hintOrder.ts)
  const turn = useHintTurn('push', !!offer && !!currentUserId);
  if (!turn || !offer || !currentUserId) return null;
  const done = () => {
    setOffer(false);
    AsyncStorage.setItem(askedKey(currentUserId), '1').catch(() => undefined);
  };
  // Direkt aus dem Tippen, sonst zeigt Safari die Frage nach der Erlaubnis nicht
  const ask = () => {
    setTries((n) => n + 1);
    enablePush().then(
      (next) => setResult(next === 'on' ? 'on' : next === 'denied' ? 'denied' : 'retry'),
      () => setResult('retry'),
    );
  };
  const system = systemName();
  // Frage und Antwort nach Marias Ablauf (2026-12-20): „Ja, einschalten“, dann der Dialog des Systems; wenn es nicht
  // geklappt hat „Mein System (…) nochmal fragen“, sonst „Erfolgreich eingeschaltet!“. Hat die Person im Dialog
  // blockiert, fragt der Browser nie wieder; dann steht dort der Weg in seine Einstellungen. Erster Text wörtlich von ihr.
  const items: ConversationItem[] = [
    {
      app:
        Platform.OS === 'web'
          ? t(
              'Auf Deinem System (Web-App) kann Dir KiezCoins gerade keine Benachrichtigungen senden. Benachrichtigungen einschalten und mit KiezCoins in Touch bleiben?',
            )
          : t(
              'Auf Deinem System ({system}) kann Dir KiezCoins gerade keine Benachrichtigungen senden. Benachrichtigungen einschalten und mit KiezCoins in Touch bleiben?',
              { system },
            ),
    },
    { reply: t('Ja, einschalten'), onPress: ask, sent: tries > 0 },
  ];
  if (result === 'on') items.push({ app: t('Erfolgreich eingeschaltet!') });
  if (result === 'retry')
    items.push(
      { app: t('Benachrichtigungen sind noch nicht eingeschaltet.') },
      { reply: t('Mein System ({system}) nochmal fragen', { system }), onPress: ask },
    );
  if (result === 'denied')
    items.push({
      app: t('{system} blockiert Benachrichtigungen für KiezCoins und fragt nicht noch einmal. So schaltest Du sie ein: {weg}', {
        system,
        weg: settingsPath(),
      }),
    });
  // Eingeschaltet ist nichts mehr offen: Die Konversation klappt nach dem Lesen von selbst zu
  return <FloatingConversation items={items} onClose={done} done={result === 'on'} sticker={<BellSticker />} />;
}

/** Browser und Betriebssystem, z. B. „Chrome auf Android“; in der App nur das Betriebssystem */
function systemName(): string {
  if (Platform.OS === 'ios') return 'iOS';
  if (Platform.OS === 'android') return 'Android';
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : t('Dein Browser');
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? t('{browser} auf {os}', { browser, os }) : browser;
}

/** Weg in die Einstellungen, wenn der Browser Benachrichtigungen blockiert */
function settingsPath(): string {
  if (Platform.OS === 'ios') return t('Einstellungen › Mitteilungen › KiezCoins › Mitteilungen erlauben.');
  if (Platform.OS === 'android') return t('Einstellungen › Apps › KiezCoins › Benachrichtigungen › Benachrichtigungen zulassen.');
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return t('Einstellungen › Mitteilungen › KiezCoins › Mitteilungen erlauben.');
  if (/Firefox\//.test(ua))
    return t(
      'Tippe in der Adresszeile auf das Symbol links neben kiezcoins.de und hebe bei „Benachrichtigungen senden“ die Blockierung auf. Lade die Seite danach neu.',
    );
  if (/Chrome\/|Edg\//.test(ua))
    return t(
      'Tippe in der Adresszeile auf das Symbol links neben kiezcoins.de und schalte „Benachrichtigungen“ ein. Lade die Seite danach neu.',
    );
  if (/Safari\//.test(ua))
    return t('Safari › Einstellungen › Websites › Benachrichtigungen › kiezcoins.de › Erlauben. Lade die Seite danach neu.');
  return t('Erlaube Benachrichtigungen für kiezcoins.de in den Einstellungen Deines Browsers. Lade die Seite danach neu.');
}
