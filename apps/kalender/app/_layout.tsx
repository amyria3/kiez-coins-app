// Zuerst: Merker `_v` aus der Adresse, Ersatz für Safari (lib/webStart.ts)
import '../lib/webStart';
// Vor allen Modulen, die den Speicher des Browsers lesen: Vorführung auf kiezcoins.de (presentationKalender.ts)
import { PRESENTATION } from '@kiezcoins/daten/lib/presentation';
import { useEffect, useState } from 'react';
import { Appearance, Platform, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SplashScreen, Stack, router, useGlobalSearchParams } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { loadLanguage, useTexts } from '@kiezcoins/sprache/texts';
import { loadTexts } from '@kiezcoins/daten/lib/textsRemote';
import { translateAlerts } from '@kiezcoins/ui/components/T';
import { WebAlertHost } from '@kiezcoins/ui/components/WebAlert';
import { WebSafeArea } from '@kiezcoins/ui/components/WebSafeArea';
import { KeyboardProvider } from '@kiezcoins/ui/components/Keyboard';
import { useAppFonts } from '@kiezcoins/ui/theme/fonts';
import { appLook, keepOwnLook, paintLookPage, useLook } from '@kiezcoins/ui/theme/look';
import { SpaceScreen } from '@kiezcoins/ui/theme/signal';
import { color, grain, grainSize, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { hoverTone } from '@kiezcoins/ui/components/HoverFill';
import { katerSaying } from '@kiezcoins/sprache/kater';
import { StartFilm } from '@kiezcoins/ui/components/StartFilm';
import { loadStartFilmDue } from '@kiezcoins/ui/lib/startFilm';
import { useSession } from '@kiezcoins/daten/lib/session';
import { PageTreeProvider, type PageTree } from '@kiezcoins/ui/lib/goBack';
import { KalenderAccount } from '../lib/account';
import { AppError, PageError } from '../components/ErrorPages';
import { KALENDER_FILM } from '../lib/startFilm';
import { useOfflineAlerts } from '@kiezcoins/daten/lib/offline';

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Wohin „Zurück“ ohne Verlauf führt (nach Neuladen oder direktem Link): flache Seiten unter „Heute“ (`/`), „Look“ und
 * „Dein Tag“ unter „Dein Konto“. Ohne diese Angabe galt der Aufbau von KiezCoins mit `/feed` als Start (Daria,
 * 2026-12-29: „Unmatched Route“ unter /kalender/feed).
 */
const PAGES: PageTree = { home: '/', parents: { '/look': '/konto', '/dein-tag': '/konto', '/deine-kalender': '/konto', '/termin': '/', '/eintrag': '/', '/gruppe': '/deine-kalender', '/teilen': '/deine-kalender', '/ohne-mail': '/anmelden', '/warum': '/', '/passende-zeiten': '/konto' } };
// Eigene Look-Wahl, unabhängig von KiezCoins: Kiez hell wie die Entwürfe (Blatt F), bis man im Kalender selbst wählt.
// Sonst übernahm der Kalender im Browser die Wahl aus KiezCoins, etwa Mono (Maria, 2026-12-29: „im Kalender sehe ich
// bisher nicht den Kiezlook“). `smooth`: Kiez ohne Handzeichnung wie in den Entwürfen (Blätter F, G, H, M); KiezCoins
// bleibt handgezeichnet.
keepOwnLook('kalender', { look: 'kiez', shade: 'hell', smooth: true });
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
  // Läuft heute der Startfilm? Vorher klären, damit der Tag nicht erst aufblitzt (wie KiezCoins)
  const [filmDue, setFilmDue] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    loadStartFilmDue().then(setFilmDue);
  }, []);
  const ready = timedOut || ((fontsLoaded || !!fontError) && languageReady && filmDue !== undefined);
  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
    // Vorführung: der Webseite sagen, dass das Telefon die App zeigen kann (scripts/build-download-site.mjs, Themenseiten)
    if (Platform.OS === 'web' && PRESENTATION && window.parent !== window) {
      const timer = setTimeout(() => window.parent.postMessage({ kc: 'bereit' }, '*'), 400);
      return () => clearTimeout(timer);
    }
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <WebSafeArea>
        <KeyboardProvider>
          <KalenderAccount>
            <ProbeWidth>{(w) => <Pages key={w} filmDue={false} />}</ProbeWidth>
          </KalenderAccount>
        </KeyboardProvider>
      </WebSafeArea>
      {Platform.OS === 'web' ? <WebAlertHost /> : null}
    </SafeAreaProvider>
  );
}

/**
 * Start wie in KiezCoins (Maria, 2026-12-28: „zum Start in den Kalender gehört natürlich wieder die Katzenanimation“):
 * der Startfilm mit „Überspringen“ einmal am Tag, danach beim Kaltstart der blinzelnde Kater, wenn angemeldet.
 */
function Pages({ filmDue }: { filmDue: boolean }) {
  const lookChanges = useLook();
  // Merker `_v` nach dem Neuladen wegen eines neuen Stands: Der Router liest die Adresse vor lib/webStart.ts, deshalb
  // hier aus den Parametern nehmen
  const { _v: reloadMark } = useGlobalSearchParams<{ _v?: string }>();
  useEffect(() => {
    if (reloadMark) router.setParams({ _v: undefined });
  }, [reloadMark]);
  useTexts();
  // Abgelehnt oder auf zwei Geräten geändert, nachdem es ohne Netz eingetragen war (offline/index.ts)
  useOfflineAlerts();
  const { loading, session } = useSession();
  const [film, setFilm] = useState<'first' | 'again' | 'off'>(filmDue ? 'first' : 'off');
  const [checked, setChecked] = useState(filmDue);
  useEffect(() => {
    if (checked || loading) return;
    setChecked(true);
    if (session) setFilm('again');
  }, [checked, loading, session]);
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
    // iPhone: Uhrzeit und Batterie folgen dem Look, nicht dem System, wie KiezCoins (src/app/_layout.tsx). Ohne das stand
    // die Statusleiste weiß auf dem hellen Grund (Maria, 2026-12-29, TestFlight: „falsche Farbe der Statusleiste“).
    // „Wie das Gerät“ gibt das Fenster wieder frei, sonst läse look.ts den eigenen Wert zurück.
    if (Platform.OS === 'ios') Appearance.setColorScheme(appLook.shade === 'system' ? 'unspecified' : appLook.scheme);
  }, [lookChanges]);
  const statusStyle = appLook.scheme === 'dark' ? 'light' : 'dark';
  return (
    <PageTreeProvider value={PAGES}>
      {/* iPhone: Jede Seite setzt die Statusleiste selbst (`statusBarStyle` unten, braucht
          UIViewControllerBasedStatusBarAppearance in app.json). Seit iOS 26 greift der app-weite Weg von
          `expo-status-bar` dort nicht mehr. */}
      {Platform.OS === 'ios' ? null : <StatusBar style={statusStyle} />}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.bg.screen, ...groundStyle },
          statusBarStyle: Platform.OS === 'ios' ? statusStyle : undefined,
        }}
        screenLayout={({ children }) => <SpaceScreen space="me">{children}</SpaceScreen>}
        // Jede Seite fängt ihren eigenen Absturz ab, wie in KiezCoins
        unstable_screenErrorBoundary={PageError}
      />
      {film === 'off' ? null : <StartFilm film={KALENDER_FILM} again={film === 'again'} saying={() => katerSaying('wiederkommen')?.text ?? null} onDone={() => setFilm('off')} onFail={() => setFilm('off')} />}
    </PageTreeProvider>
  );
}

/** Absturz beim Rendern: Fehlerseite statt weißem Bildschirm (wie KiezCoins, src/app/_layout.tsx) */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <AppError error={error} retry={retry} />;
}

// PROBE (vorübergehend): Breiten 320–430 nacheinander, je 30 s, Breite oben links eingeblendet
const PROBE_WIDTHS = [320, 360, 375, 390, 430];
function ProbeWidth({ children }: { children: (w: number) => React.ReactNode }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => (x + 1) % PROBE_WIDTHS.length), 30000);
    return () => clearInterval(id);
  }, []);
  const w = PROBE_WIDTHS[n];
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: w, borderRightWidth: 1, borderColor: 'red' }}>{children(w)}</View>
      <Text style={{ position: 'absolute', left: 4, bottom: 4, fontSize: 12, color: 'red' }}>{w}</Text>
    </View>
  );
}
