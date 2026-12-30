import { useEffect, useState } from 'react';
import { Appearance, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SplashScreen, Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { loadLanguage, useTexts } from '@kiezcoins/sprache/texts';
import { translateAlerts } from '@kiezcoins/ui/components/T';
import { WebAlertHost } from '@kiezcoins/ui/components/WebAlert';
import { WebSafeArea } from '@kiezcoins/ui/components/WebSafeArea';
import { KeyboardProvider } from '@kiezcoins/ui/components/Keyboard';
import { hoverTone } from '@kiezcoins/ui/components/HoverFill';
import { useAppFonts } from '@kiezcoins/ui/theme/fonts';
import { appLook, keepOwnLook, paintLookPage, useLook } from '@kiezcoins/ui/theme/look';
import { SpaceScreen } from '@kiezcoins/ui/theme/signal';
import { color, grain, grainSize, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { PageTreeProvider, type PageTree } from '@kiezcoins/ui/lib/goBack';

import { prepareWake } from '../lib/hintergrund';
import { useOpenFromPush } from '../lib/push';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** „Zurück“ ohne Verlauf führt zu „Deine Sperrzeiten“ */
const PAGES: PageTree = {
  home: '/',
  parents: { '/sperrzeit': '/', '/loeschen-erschweren': '/', '/einrichten': '/', '/vertrauen': '/', '/freigaben': '/', '/notfall': '/' },
};
// Eigener Look wie der Kalender: Kiez hell, ohne Handzeichnung, bis man selbst wählt
keepOwnLook('detox', { look: 'kiez', shade: 'hell', smooth: true });
translateAlerts();

/**
 * Rahmen von KiezCoins Digital Detox: Schrift, Sprache, Look und Bauteile aus den gemeinsamen Paketen. Kein Konto:
 * Sperrzeiten liegen auf dem Gerät (lib/store.ts), gesperrt wird über Apples Bildschirmzeit. Nur der Notfall
 * spricht mit dem Server (lib/notfall.ts).
 */
export default function Layout() {
  const [fontsLoaded, fontError] = useAppFonts();
  const [languageReady, setLanguageReady] = useState(false);
  useEffect(() => {
    loadLanguage().finally(() => setLanguageReady(true));
  }, []);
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
          <Pages />
        </KeyboardProvider>
      </WebSafeArea>
      {Platform.OS === 'web' ? <WebAlertHost /> : null}
    </SafeAreaProvider>
  );
}

function Pages() {
  const lookChanges = useLook();
  useOpenFromPush();
  useEffect(() => {
    prepareWake();
  }, []);
  useTexts();
  useEffect(() => {
    paintLookPage({
      ground: color.bg.screen,
      ink: color.text.primary,
      hover: hoverTone(),
      selection: color.selection,
      scrollbar: color.accent.primary,
      scheme: appLook.scheme,
      grain: grain(),
      grainSize: grainSize(),
    });
    if (Platform.OS === 'ios') Appearance.setColorScheme(appLook.shade === 'system' ? 'unspecified' : appLook.scheme);
  }, [lookChanges]);
  const statusStyle = appLook.scheme === 'dark' ? 'light' : 'dark';
  return (
    <PageTreeProvider value={PAGES}>
      {Platform.OS === 'ios' ? null : <StatusBar style={statusStyle} />}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.bg.screen, ...groundStyle },
          statusBarStyle: Platform.OS === 'ios' ? statusStyle : undefined,
        }}
        screenLayout={({ children }) => <SpaceScreen space="me">{children}</SpaceScreen>}
      />
    </PageTreeProvider>
  );
}
