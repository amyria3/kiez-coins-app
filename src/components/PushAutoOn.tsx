import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHAT_GAP_CHANGE, ChatReply, Notice } from './Content';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';
import { themed, color, radius, space } from '../theme/tokens';

import { useAuth } from '../data/auth';
import { enablePush, pushState } from '../data/push';
import { useStore } from '../data/store';
import { t } from '../data/texts';

/** Je Konto und Gerät einmal: danach entscheidet die Person unter Dein Konto › Benachrichtigungen */
const askedKey = (userId: string) => `push-auto-asked:${userId}`;

/**
 * Push-Nachrichten sind von selbst an (Maria, 2026-12-20: „Dann müssen wir automatisch bei allen Benachrichtigungen
 * einschalten“). In der Datenbank sind alle Schalter ab Werk an; es fehlte nur, dass das Gerät sich anmeldet, und die
 * App fragte nirgends danach (der Schritt im Onboarding ist seit 28.10.2026 ausgeblendet).
 *
 * - iPhone und Android: Beim ersten Start nach der Anmeldung meldet die App das Gerät an. Das System fragt dabei
 *   einmal nach der Erlaubnis; ohne dieses Tippen der Person geht es nicht. Ist sie schon erteilt, geht es still.
 * - Web-App: Browser fragen nur nach einem Tippen der Person (Safari zeigt die Frage sonst gar nicht). Eine sachliche
 *   Systemmeldung bietet es deshalb einmal an, mit „Ja, einschalten“ und bei Bedarf „nochmal fragen“.
 *
 * Nur, wenn der Hauptschalter `push` an ist (wer ihn ausgeschaltet hat, wird nicht gefragt), und je Konto und Gerät
 * höchstens einmal. Nicht während Onboarding und Tour und nicht auf der Seite Benachrichtigungen.
 */
export function PushAutoOn() {
  const { session } = useAuth();
  const { mode, profile, currentUserId } = useStore();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [offer, setOffer] = useState(false);
  // Ergebnis des letzten Dialogs und wie oft gefragt wurde
  const [result, setResult] = useState<'on' | 'retry' | 'denied' | null>(null);
  const [tries, setTries] = useState(0);
  // Auf der Seite Benachrichtigungen selbst stehen die Schalter schon da
  const blocked =
    pathname.startsWith('/onboarding') || pathname.startsWith('/tour') || pathname.startsWith('/account/notifications');
  const ready = mode === 'live' && !!session && !!currentUserId && profile.push && profile.onboarded && !blocked;

  useEffect(() => {
    if (!ready || !currentUserId) return;
    let active = true;
    (async () => {
      try {
        if (await AsyncStorage.getItem(askedKey(currentUserId))) return;
        if ((await pushState()) !== 'off' || !active) return;
        if (Platform.OS === 'web') {
          setOffer(true);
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

  if (!offer || !currentUserId) return null;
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
  return (
    <View style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12] }]} pointerEvents="box-none">
      {/* Frage und Antwort wie im Chat, weil es mehrere Schritte sind (Maria, 2026-12-20: „wir wollten für
          mehrschrittige Interaktionen immer Frage-Antwort nutzen“). Sachliche Systemmeldung, nicht der Kater
          („Das kann eine Systemnachricht sein, sachlich“). Erster Text wörtlich von ihr. Ablauf nach ihren Worten:
          „Ja, einschalten“, dann der Dialog des Systems, und wenn es nicht geklappt hat „Mein System (…) nochmal
          fragen“. Hat die Person im Dialog blockiert, fragt der Browser nie wieder; dann steht dort der Weg in seine
          Einstellungen. */}
      <View style={styles.panel}>
        <Notice
          message={t(
            'Auf Deinem System (Web-App) kann Dir KiezCoins gerade keine Benachrichtigungen senden. Benachrichtigungen einschalten und mit KiezCoins in Touch bleiben?',
          )}
          onClose={done}
        />
        <View style={styles.reply}>
          <ChatReply label={t('Ja, einschalten')} sent={tries > 0} onPress={ask} />
        </View>
        {result === 'on' ? (
          <View style={styles.reply}>
            <Notice message={t('Benachrichtigungen sind auf diesem Gerät eingeschaltet.')} />
          </View>
        ) : null}
        {result === 'retry' ? (
          <>
            <View style={styles.reply}>
              <Notice message={t('Benachrichtigungen sind noch nicht eingeschaltet.')} />
            </View>
            <View style={styles.reply}>
              <ChatReply label={t('Mein System ({system}) nochmal fragen', { system })} sent={false} onPress={ask} />
            </View>
          </>
        ) : null}
        {result === 'denied' ? (
          <View style={styles.reply}>
            <Notice
              message={t(
                '{system} blockiert Benachrichtigungen für KiezCoins und fragt nicht noch einmal. So schaltest Du sie ein: {weg}',
                {
                  system,
                  weg: settingsPath(),
                },
              )}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Browser und Betriebssystem, z. B. „Chrome auf Android“ */
function systemName(): string {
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

const styles = themed(() =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: space[16],
      right: space[16],
      zIndex: 20,
    },
    // Eigene Fläche wie der Hinweis „Auf den Home-Bildschirm“ (InstallHint), damit der Inhalt darunter nicht durchscheint
    panel: {
      backgroundColor: color.bg.screen,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: color.line.hairline,
      padding: space[12],
    },
    // Wechsel zwischen App und eigener Antwort wie im Chat (SetupSteps)
    reply: { marginTop: CHAT_GAP_CHANGE },
  }),
);
