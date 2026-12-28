// Vorführmodus zuerst: legt vor allen anderen Modulen fest, ob die App ihren Speicher im Arbeitsspeicher hält
import { PRESENTATION } from '@kiezcoins/daten/lib/presentation';
import { DesktopFrame } from '../components/DesktopNav';
import { useEffect, useRef, useState } from 'react';
import { Appearance, AppState, Platform, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack, useGlobalSearchParams, usePathname, useRouter, type Href } from 'expo-router';
import { trackPath } from '../lib/backLabel';
import { NOTICE_DELAY_MS, playKaterSound } from '../lib/katerSound';
import { katerSoundsNow } from '../data/features';
import { onPushOpen, onReminderPush, setOpenPath } from '../data/pushNative';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Karla_300Light } from '@expo-google-fonts/karla/300Light';
import { Karla_400Regular } from '@expo-google-fonts/karla/400Regular';
import { Karla_500Medium } from '@expo-google-fonts/karla/500Medium';
import { Karla_600SemiBold } from '@expo-google-fonts/karla/600SemiBold';
import { Karla_300Light_Italic } from '@expo-google-fonts/karla/300Light_Italic';
import { Karla_400Regular_Italic } from '@expo-google-fonts/karla/400Regular_Italic';
import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight/600SemiBold';
import { Unbounded_300Light } from '@expo-google-fonts/unbounded/300Light';
import { Unbounded_500Medium } from '@expo-google-fonts/unbounded/500Medium';
import { SpaceGrotesk_300Light } from '@expo-google-fonts/space-grotesk/300Light';
import { SpaceGrotesk_400Regular } from '@expo-google-fonts/space-grotesk/400Regular';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceMono_400Regular } from '@expo-google-fonts/space-mono/400Regular';

import { WebAlertHost } from '@kiezcoins/ui/components/WebAlert';
import { PresentationBridge } from '../components/PresentationBridge';
import { ShareDialogHost } from '../components/ShareDialog';
import { CrosspostDialogHost } from '../components/CrosspostDialog';
import { StackDialogHost } from '../components/routine/stacks';
import { TourOffer } from '../components/TourOffer';
import { AuthProvider, useAuth } from '../data/auth';
import { StoreProvider } from '../data/store';
import { translateAlerts } from '@kiezcoins/ui/components/T';
import { getLanguageChanges, loadLanguage, useTexts } from '@kiezcoins/sprache/texts';
import { loadTexts } from '../data/textsRemote';
import { registerWebFonts } from '../lib/webFonts';
import { LoadingScreen } from '@kiezcoins/ui/components/GearsLoader';
import { StartFilm } from '../components/StartFilm';
import { handStartFilmToWelcome, loadStartFilmDue } from '../lib/startFilm';
import { InstallHint } from '../components/InstallHint';
import { WebSafeArea } from '@kiezcoins/ui/components/WebSafeArea';
import { FrontSpaceProvider } from '@kiezcoins/ui/theme/signal';
import { RouteSpace } from '../components/RouteSpace';
import { KeyboardProvider } from '@kiezcoins/ui/components/Keyboard';
import { FriendInviteNotice } from '../components/FriendInviteNotice';
import { PushAutoOn } from '../components/PushAutoOn';
import { BadgeNotice } from '../components/BadgeNotice';
import { NewsHint } from '../components/NewsHint';
import { UpdateHint } from '../components/UpdateHint';
import { color, grain, grainSize, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { ErrorScreen, ScreenError } from '../components/ErrorScreen';
import { setLastScreen } from '../lib/errorReport';
import { HeartBurst } from '../components/HeartBurst';
import { markIntroDone } from '../lib/intro';
import { appLook, paintLookPage, useLook } from '@kiezcoins/ui/theme/look';
import { hoverTone } from '@kiezcoins/ui/components/HoverFill';

SplashScreen.preventAutoHideAsync();

/** Stand des Starts für die Fehleranzeige in public/index.html */
function setStartInfo(info: string) {
  if (typeof window !== 'undefined') (window as unknown as { __kiezStart?: string }).__kiezStart = info;
}
// Nach WebAlert: Rückfragen erscheinen in der gewählten Sprache
translateAlerts();

const FONT_FILES = {
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Karla_300Light,
  Karla_400Regular,
  Karla_500Medium,
  Karla_600SemiBold,
  // Echte Kursivschnitte für Namen in festen Sätzen (`nameFont` in tokens.ts)
  Karla_300Light_Italic,
  Karla_400Regular_Italic,
  InterTight_600SemiBold,
  Unbounded_300Light,
  Unbounded_500Medium,
  // Klartext (2026-11-29)
  SpaceGrotesk_300Light,
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceMono_400Regular,
};
// Im Web meldet src/lib/webFonts.ts die Schriften nur an; der Browser lädt, was die Seite braucht, und der Start
// wartet nicht darauf (Daria, 2026-11-23). Auf dem Handy lädt useFonts alle Schriften vor dem Start.
const useAppFonts: () => [boolean, Error | null] =
  Platform.OS === 'web'
    ? () => {
        registerWebFonts(FONT_FILES);
        return [true, null];
      }
    : () => useFonts(FONT_FILES);

// Navigation laut Figma-Annotationen: Push = Stack, Modal = von unten.
// Kopfzeilen kommen aus der Komponente NavigationBar, daher headerShown: false.
export default function RootLayout() {
  const [fontsLoaded, fontError] = useAppFonts();

  // Sprache (gespeicherte Wahl oder Handy), danach rendern
  const [languageReady, setLanguageReady] = useState(false);
  useEffect(() => {
    loadLanguage().finally(() => setLanguageReady(true));
  }, []);

  // Geänderte Texte aus dem CMS (Tabelle app_texts): beim Start und jedes Mal, wenn die App wieder nach vorn kommt;
  // dabei geht nur eine kurze Standabfrage raus, Zeilen nur nach einer Änderung (src/data/textsRemote.ts)
  useEffect(() => {
    loadTexts();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && loadTexts());
    return () => sub.remove();
  }, []);

  // Läuft heute der Startfilm? Vor dem ersten Rendern klären, damit nicht erst der alte Startbildschirm aufblitzt
  const [filmDue, setFilmDue] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    loadStartFilmDue().then(setFilmDue);
  }, []);

  // Spätestens nach 3 Sekunden starten, auch wenn Schrift oder Sprache hängen (Safari, Daria 23.10.2026).
  // Ohne Inter springt der Browser auf die Systemschrift, die App bleibt bedienbar.
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  const ready = timedOut || ((fontsLoaded || !!fontError) && languageReady && filmDue !== undefined);
  setStartInfo(`Schrift ${fontsLoaded ? 'ok' : fontError ? 'Fehler' : 'lädt'}, Sprache ${languageReady ? 'ok' : 'lädt'}${timedOut ? ', Zeitlimit' : ''}`);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  // Seit SDK 58 liefert Expo Router im Web keine Safe-Area-Abstände mehr. Ohne eigenen Provider
  // liegt der Kopf der Web-App auf dem Home-Bildschirm unter der Statusleiste (Daria, 2026-10-23).
  return (
    <SafeAreaProvider>
      <WebSafeArea>
        {/* Seiten rücken über die Tastatur, auf allen Plattformen gleich (Keyboard.tsx) */}
        <KeyboardProvider>
          <StoreProvider>
            <AuthProvider>
              <RootStack filmDue={filmDue === true} />
            </AuthProvider>
          </StoreProvider>
        </KeyboardProvider>
      </WebSafeArea>
    </SafeAreaProvider>
  );
}

/**
 * Push für ein anderes Konto auf diesem Gerät (2026-11-30, Edge Function `push`): Der Link trägt `?konto=<id>`. Ist das
 * Konto auf diesem Gerät angemeldet, wechselt die App dorthin. Nur zwischen Konten, die hier schon angemeldet sind;
 * je Link ein Versuch.
 */
function useAccountFromLink() {
  const { konto } = useGlobalSearchParams<{ konto?: string }>();
  const { session, accounts, switchAccount } = useAuth();
  const tried = useRef<string | null>(null);
  const userId = session?.user.id;
  useEffect(() => {
    if (typeof konto !== 'string' || !userId || konto === userId || tried.current === konto) return;
    if (!accounts.some((a) => a.userId === konto)) return;
    tried.current = konto;
    switchAccount(konto);
  }, [konto, userId, accounts, switchAccount]);
}

function RootStack({ filmDue }: { filmDue: boolean }) {
  const { loading, session } = useAuth();
  // Look gewechselt: Leiste, Grund der Seite und Navigator neu zeichnen; die Seiten selbst rufen useLook ebenfalls
  const lookChanges = useLook();
  // Neue Sprache: Navigation neu aufbauen, damit jeder Screen die neuen Texte zeigt. Nur bei einem Wechsel durch
  // Dich, nicht beim Laden der gespeicherten Sprache (getLanguageChanges, Daria, 2026-11-13).
  useTexts();
  const languageChanges = getLanguageChanges();
  // Aktueller Screen für den Fehlerbericht
  const pathname = usePathname();
  // Startbildschirm: Zahnräder unten, dann der Kater mit dem Besen (Daria, 2026-10-24). Die Digitale Visitenkarte
  // (/s/<kurzname>/visitenkarte, seit 02.12.2026 auch die Personenkarte /k/<schlüssel>) startet ohne, damit sie nach
  // dem Scannen sofort erscheint (Daria, 2026-11-23).
  const [intro, setIntro] = useState(() => !pathname.startsWith('/s/') && !pathname.startsWith('/k/'));
  // Startfilm statt der Zahnräder, höchstens einmal am Tag (Maria Arkadieff, 2026-12-27, components/StartFilm.tsx). Nicht
  // im Vorführmodus; spielt er nicht, übernimmt der bisherige Startbildschirm. Ohne Anmeldung läuft er auf der Begrüßung
  // (Maria, 2026-12-28): Dann geht er dorthin, und hier endet der Startbildschirm, sobald die Anmeldung gelesen ist.
  const [film, setFilm] = useState(() => filmDue && intro && !PRESENTATION);
  useEffect(() => {
    if (!film || loading || session) return;
    handStartFilmToWelcome();
    markIntroDone();
    setFilm(false);
    setIntro(false);
  }, [film, loading, session]);
  // Wer die App nach Mitternacht aus dem Hintergrund holt, hat keinen Kaltstart: Auch dann läuft der Film einmal am Tag
  // (Maria Arkadieff, 2026-12-28: „Muss nur abgespielt werden einmal am Tag“). Nur angemeldet, die Begrüßung zeigt ihn
  // sonst selbst; nicht auf der Digitalen Visitenkarte.
  // Zweiter Start des Tages, angemeldet: Der Kater blinzelt kurz, darunter ein Spruch (StartFilm `again`, Maria
  // Arkadieff, 2026-12-28). Nicht angemeldet zeigt die Begrüßung dasselbe.
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!intro || film || again || loading) return;
    if (session && !PRESENTATION) {
      setAgain(true);
      return;
    }
    markIntroDone();
    setIntro(false);
  }, [intro, film, again, loading, session]);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  useEffect(() => {
    if (PRESENTATION) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !sessionRef.current) return;
      if (pathRef.current.startsWith('/s/') || pathRef.current.startsWith('/k/')) return;
      loadStartFilmDue().then((due) => due && setFilm(true));
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (intro) return;
    markIntroDone();
    paintLookPage({
      ground: color.bg.screen,
      ink: color.text.primary,
      hover: hoverTone(),
      selection: color.selection,
      scheme: appLook.scheme,
      grain: grain(),
      grainSize: grainSize(),
    });
    // iPhone: Uhrzeit und Batterie folgen dem Look, nicht dem System (Daria, 03.12.2026: weiß auf hellem Grund). iOS färbt
    // die Statusleiste nach dem Erscheinungsbild des Fensters; `expo-status-bar` allein setzte sich dort nicht durch.
    // „Wie das Gerät“ gibt das Fenster wieder frei, sonst läse look.ts den eigenen Wert zurück.
    if (Platform.OS === 'ios') Appearance.setColorScheme(appLook.shade === 'system' ? 'unspecified' : appLook.scheme);
    // Grund hinter den Seiten im Look (Flackern unter Android, 22.12.2026): Beim Seitenwechsel blendet Android die neue
    // Seite aus dem Nichts ein und die alte halb aus (react-native-screens, Animation `default`). Dazwischen schien der
    // Fenstergrund aus app.json durch (#1F2123), auf hellem Look ein dunkler Blitz bei jedem Wechsel.
    if (Platform.OS !== 'web') SystemUI.setBackgroundColorAsync(color.bg.screen).catch(() => {});
    // Zahnräder aus public/index.html (dort ausgeblendet, 2026-12-28) sicher wegräumen
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.getElementById('boot')?.remove();
      document.getElementById('boot-moment')?.remove();
    }
  }, [intro, lookChanges]);
  useEffect(() => setLastScreen(pathname), [pathname]);
  // Wohin der Pfeil „‹ Zurück zu …“ führt (lib/backLabel.ts)
  useEffect(() => trackPath(pathname), [pathname]);
  // Android-App: Tippen auf eine Push-Nachricht öffnet ihre Seite (Daria, 2026-11-16; Web macht das der Service Worker)
  const router = useRouter();
  useEffect(() => onPushOpen((url) => router.push(url as Href)), [router]);
  // Für die Stille im offenen Chat (quietInOpenApp in src/data/pushTarget.ts)
  useEffect(() => setOpenPath(pathname), [pathname]);
  // Web-App: Erinnerung kommt an, während die App offen ist → der Kater miaut (Maria, 2026-12-21)
  useEffect(
    () =>
      onReminderPush(() => {
        if (katerSoundsNow().reminders) playKaterSound('erinnerung', NOTICE_DELAY_MS);
      }),
    [],
  );
  useAccountFromLink();
  // Erst rendern, wenn die gespeicherte Sitzung gelesen ist, sonst springt der Start kurz ins Onboarding.
  setStartInfo(loading ? 'Anmeldung lädt' : 'App gerendert');
  if (loading && !intro) return <LoadingScreen />;
  // Während der Startanimation hell: ihr Grund ist in jedem Look dunkel (Daria, 2026-11-28). Der Startfilm steht auf dem
  // Grund der App, dort wie in der App.
  // Start und App stehen auf dem Grund des Looks (seit 2026-12-28 ohne dunklen Zahnrad-Start)
  const statusStyle = appLook.scheme === 'dark' ? 'light' : 'dark';

  // Der Startbildschirm steht immer an derselben Stelle im Baum, damit er beim Ende des Ladens nicht neu startet.
  return (
    <>
      {loading ? null : (
        <>
        {/* iPhone: Die Statusleiste setzt jede Seite selbst (`statusBarStyle` unten). Seit iOS 26 greift der app-weite Weg
            von `expo-status-bar` dort nicht mehr, Uhrzeit und Batterie blieben weiß (Daria, 03.12.2026). */}
        {Platform.OS === 'ios' ? null : <StatusBar style={statusStyle} />}
        {/* Hinweise erst nach dem Startbildschirm, sonst liegen sie über ihm oder laufen ungesehen darunter ab */}
        {/* Vorführmodus (/betriebe): keine Hinweise, Abzeichen und Angebote über der vorgeführten Seite */}
        {intro || PRESENTATION ? null : <BadgeNotice />}
        {/* Desktop-Fassung ab 680 px (`DESKTOP_FROM`): Seitenleiste links, Inhalt in Lesebreite (Daria, 2026-11-28, components/DesktopNav.tsx) */}
        <DesktopFrame>
        <Stack
          key={languageChanges}
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.screen, ...groundStyle }, statusBarStyle: Platform.OS === 'ios' ? statusStyle : undefined }}
          // Bereich (Theme) jeder Seite an einer Stelle: aus Route und Post (Daria, 2026-11-15, components/RouteSpace.tsx)
          screenLayout={({ route, children }) => <RouteSpace route={route}>{children}</RouteSpace>}
          // Jede Seite fängt ihren eigenen Absturz ab, Seitenleiste und Zurück bleiben (Daria, 01.12.2026)
          unstable_screenErrorBoundary={ScreenError}
        >
          {/* Vollbild ohne Wegwischen: Schließen nur über das X, damit die Frage nach dem Entwurf kommt
              und die Vorschau nicht wie ein Overlay wirkt, dessen Wischen mit den Gesten der Vorschau konkurriert */}
          {/* Routine liegt links neben den Reitern und kommt von links herein (Daria, 2026-11-10) */}
          <Stack.Screen name="routine/index" options={{ animation: 'slide_from_left' }} />
          {/* Nachrichten und Konto bewegen sich selbst wie die Reiter im Feed (lib/pageSlide, Daria, 2026-11-17) */}
          <Stack.Screen name="chat/index" options={{ animation: 'none' }} />
          <Stack.Screen name="account/index" options={{ animation: 'none' }} />
          <Stack.Screen name="challenge/create" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          {/* Browser: Der Feed bleibt unter der Detailseite sichtbar, damit Wischen nach rechts ihn zeigt (HeroScreen) */}
          <Stack.Screen
            name="challenge/[id]/index"
            options={Platform.OS === 'web' ? { presentation: 'containedTransparentModal', contentStyle: { backgroundColor: 'transparent' } } : {}}
          />
          <Stack.Screen name="challenge/[id]/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="challenge/[id]/complete/index" options={{ presentation: 'modal' }} />
          <Stack.Screen name="challenge/[id]/complete/payout" options={{ presentation: 'modal', gestureEnabled: false }} />
          <Stack.Screen name="challenge/[id]/review/reject" options={{ presentation: 'modal' }} />
          <Stack.Screen name="user/[id]/report/index" options={{ presentation: 'modal' }} />
          <Stack.Screen name="challenge/[id]/report/index" options={{ presentation: 'modal' }} />
          <Stack.Screen name="demo" options={{ presentation: 'modal' }} />
          <Stack.Screen name="badge/[kind]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="challenge/[id]/complete/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="challenge/[id]/review/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="challenge/[id]/pay/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="challenge/[id]/received/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="user/[id]/report/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="challenge/[id]/report/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="account/support/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="account/pause/success" options={{ gestureEnabled: false }} />
          <Stack.Screen name="account/delete/success" options={{ gestureEnabled: false }} />
        </Stack>
        </DesktopFrame>
          {intro || PRESENTATION ? null : (
            <>
              <InstallHint />
              <FriendInviteNotice />
              <PushAutoOn />
              <UpdateHint />
              <NewsHint />
            </>
          )}
          {/* Dialoge über der App in der Farbe der vorderen Seite, z. B. gelb in „Me & Myself“ (Daria, 2026-11-13) */}
          <FrontSpaceProvider>
            <ShareDialogHost />
            <WebAlertHost />
            <CrosspostDialogHost />
            <StackDialogHost />
          </FrontSpaceProvider>
          {intro || PRESENTATION ? null : <TourOffer />}
          {PRESENTATION ? <PresentationBridge /> : null}
          <HeartBurst />
        </>
      )}
      {film ? (
        // Bis die Anmeldung gelesen ist, nur der Grund: Erst dann steht fest, ob der Film hier oder auf der Begrüßung läuft
        loading || !session ? (
          <View style={[StyleSheet.absoluteFill, { zIndex: 11, backgroundColor: color.bg.screen }]} />
        ) : (
        <StartFilm
          onDone={() => {
            markIntroDone();
            setFilm(false);
            setIntro(false);
          }}
          onFail={() => setFilm(false)}
        />
        )
      ) : again && intro ? (
        <StartFilm
          again
          onDone={() => {
            markIntroDone();
            setAgain(false);
            setIntro(false);
          }}
          onFail={() => undefined}
        />
      ) : intro ? (
        // Ohne Film nur der Grund, bis die Anmeldung gelesen ist, dann gleich die App. Die Zahnräder laufen beim Start
        // nicht mehr (Maria Arkadieff, 2026-12-28: „Lass uns die Zahnräder aufbewahren für später … Wartungsarbeiten
        // oder wenn irgendwas kaputt geht“); StartKater.tsx bleibt dafür liegen.
        <View style={[StyleSheet.absoluteFill, { zIndex: 11, backgroundColor: color.bg.screen }, appLook.isDark ? groundStyle : null]} />
      ) : null}
    </>
  );
}

/**
 * Absturz beim Rendern: Fehler-Screen mit Fehlerbericht statt schwarzem Bildschirm (Daria, 23. und 25.10.2026).
 * Expo Router zeigt diese Komponente, wenn ein Screen darunter einen Fehler wirft.
 */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <ErrorScreen error={error} retry={retry} />;
}
