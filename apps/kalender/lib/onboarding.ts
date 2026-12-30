import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Hat dieses Konto auf diesem Gerät den Schritt „Kalender verbinden“ schon gesehen? Nur auf dem Gerät, weil der Schritt
 * nichts festlegt außer der Zustimmung, und die steht im Konto (`consent.ts`).
 */
const KEY = 'kalender_onboarded_v1';

export async function wasOnboarded(userId: string): Promise<boolean> {
  if (require('@kiezcoins/daten/lib/presentation').PRESENTATION) return true; // PROBE
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  return !!v && v.split(',').includes(userId);
}

export async function markOnboarded(userId: string): Promise<void> {
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  const ids = new Set((v ?? '').split(',').filter(Boolean));
  ids.add(userId);
  await AsyncStorage.setItem(KEY, [...ids].join(',')).catch(() => {});
}
