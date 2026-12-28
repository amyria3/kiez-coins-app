import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useLook } from '../theme/look';

/**
 * Rahmen der Kalender-App (Maria Arkadieff, 2026-12-28, Kalender als eigene App). Wird nur mit APP_VARIANT=kalender
 * gebaut (app.config.js, Router-Option `root`). Stand: Grundgerüst; Anmeldung, Schriften und der Speicher für
 * Erinnerungen, Stapel und verbundene Kalender kommen in den nächsten Schritten des Fahrplans.
 */
export default function KalenderLayout() {
  useLook();
  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </SafeAreaProvider>
  );
}
