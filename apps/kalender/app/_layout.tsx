import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { SplashScreen, Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { loadLanguage, useTexts } from '@kiezcoins/sprache/texts';
import { loadTexts } from '@kiezcoins/daten/lib/textsRemote';
import { translateAlerts } from '@kiezcoins/ui/components/T';
import { WebAlertHost } from '@kiezcoins/ui/components/WebAlert';
import { WebSafeArea } from '@kiezcoins/ui/components/WebSafeArea';
import { KeyboardProvider } from '@kiezcoins/ui/components/Keyboard';
import { useAppFonts } from '@kiezcoins/ui/theme/fonts';
import { appLook, paintLookPage, preferShade, useLook } from '@kiezcoins/ui/theme/look';
import { SpaceScreen } from '@kiezcoins/ui/theme/signal';
import { color, grain, grainSize, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { hoverTone } from '@kiezcoins/ui/components/HoverFill';
import { KalenderAccount } from '../lib/account';

SplashScreen.preventAutoHideAsync().catch(() => {});
// Hell wie die Entwürfe (Blatt F), solange niemand ein Erscheinungsbild gewählt hat
preferShade('hell');
translateAlerts();

/**
 * Rahmen des Kalenders: Schrift, Sprache und Texte wie in KiezCoins (gemeinsame Pakete), eigene Sitzung und eigenes
 * Konto (`KalenderAccount`). Jede Seite steht im Bereich „Me & Myself“ (gelb), wie die Routine in KiezCoins.
 */
export default function Layout() {
  const [fontsLoaded, fontError] = useAppFonts();
  const [languageReady, setLanguageReady] = useState(false);
  useEffect(() => {
    loadLanguage().finally(() => setLanguageReady(true));
    loadTexts();
  }, []);
  // Spätestens nach 3 Sekunden starten, auch wenn Schrift oder Sprache hängen (wie KiezCoins)
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  const ready = timedOut || ((fontsLoaded || !!fontError) && languageReady);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <WebSafeArea>
        <KeyboardProvider>
          <KalenderAccount>
            <Pages />
          </KalenderAccount>
        </KeyboardProvider>
      </WebSafeArea>
      {Platform.OS === 'web' ? <WebAlertHost /> : null}
    </SafeAreaProvider>
  );
}

function Pages() {
  const lookChanges = useLook();
  useTexts();
  useEffect(() => {
    paintLookPage({
      ground: color.bg.screen,
      ink: color.text.primary,
      hover: hoverTone(),
      selection: color.selection,
      scheme: appLook.scheme,
      grain: grain(),
      grainSize: grainSize(),
    });
  }, [lookChanges]);
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.screen, ...groundStyle } }}
      screenLayout={({ children }) => <SpaceScreen space="me">{children}</SpaceScreen>}
    />
  );
}
