import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type Native = { setDayTimes(start: string, end: string): boolean };

// Fehlt in Builds vor dem 31.12.2026, auf Android und im Browser: dann sieht Detox nur seine eigenen Zeiten
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('DetoxShare') : null;

/** Tagesbeginn und Feierabend an KiezCoins Digital Detox geben (App-Gruppe, bleibt auf dem Gerät) */
export function shareDayTimes(times: { start: string; end: string }): void {
  try {
    native?.setDayTimes(times.start, times.end);
  } catch {
    // Ohne App-Gruppe bleibt Detox bei seinen eigenen Zeiten
  }
}
