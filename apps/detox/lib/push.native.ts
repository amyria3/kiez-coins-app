import { useEffect } from 'react';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

/** Expo-Push-Adresse, damit Bitten um Freigabe die Vertrauensperson erreichen. `null` ohne Erlaubnis oder EAS-Projekt. */
export async function pushToken(ask: boolean): Promise<string | null> {
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!Device.isDevice || !projectId) return null;
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId }).catch(() => null))?.data ?? null;
}

/**
 * Erlaubnis für Mitteilungen, ohne Push-Adresse. Die Vorwarnung 5 Minuten vor der Sperre schickt Apples
 * Erweiterung als Mitteilung von Detox: ohne Erlaubnis käme sie nie an (Betriebsprüfung 2026-12-30).
 */
export async function askNotifications(): Promise<void> {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && canAskAgain) await Notifications.requestPermissionsAsync();
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Tippen auf eine Mitteilung öffnet ihre Seite: Bitte oder Nachricht (Link `kiezcoinsdetox:///freigaben` oder `/vertrauen`) */
export function useOpenFromPush() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = response?.notification.request.content.data?.url;
    if (typeof url !== 'string') return;
    if (url.endsWith('/freigaben')) router.push('/freigaben');
    else if (url.endsWith('/vertrauen')) router.push('/vertrauen');
  }, [response]);
}
