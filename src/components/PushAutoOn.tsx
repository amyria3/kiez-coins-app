import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Notice } from './Content';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';
import { themed, space } from '../theme/tokens';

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
 *   Systemmeldung sagt deshalb einmal, dass Push an ist und der Browser die Erlaubnis braucht, mit „Erlauben“.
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
  // Auf der Seite Benachrichtigungen selbst stehen die Schalter schon da
  const blocked = pathname.startsWith('/onboarding') || pathname.startsWith('/tour') || pathname.startsWith('/account/notifications');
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
  return (
    <View style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12] }]} pointerEvents="box-none">
      {/* Sachliche Systemmeldung, nicht der Kater (Maria, 2026-12-20: „Das kann eine Systemnachricht sein, sachlich“), Text wörtlich von ihr */}
      <Notice
        message={t('Auf Deinem System (Web-App) kann Dir KiezCoins gerade keine Benachrichtigungen senden. Benachrichtigungen einschalten und mit KiezCoins in Touch bleiben?')}
        action={{
          label: t('Einschalten'),
          onPress: () => {
            done();
            // Direkt aus dem Tippen, sonst zeigt Safari die Frage nach der Erlaubnis nicht
            enablePush().catch(() => undefined);
          },
        }}
        onClose={done}
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { position: 'absolute', left: space[16], right: space[16], zIndex: 20 },
}));
