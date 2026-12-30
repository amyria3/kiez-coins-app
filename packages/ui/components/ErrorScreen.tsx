import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { FieldScrollView } from './Nudge';
import { MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';
import { t } from '@kiezcoins/sprache/texts';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import * as Updates from 'expo-updates';

import { webBase } from '../lib/webBase';
import { useGoBack } from '../lib/goBack';
import { themed, color, radius, space, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { WEB_MAX_WIDTH, usePageGutter } from '@kiezcoins/ui/theme/layout';

/**
 * Fehlerbericht senden (2026-12-29): Die App gibt die Wege hinein, weil `ui` die Datenbank nicht kennt. KiezCoins und
 * der Kalender nehmen beide `@kiezcoins/daten/lib/errorReport` (Tabelle `error_reports`, sonst E-Mail).
 */
export type ErrorReporting = {
  build: (error: unknown, comment: string) => unknown;
  send: (report: unknown) => Promise<void>;
  mail: (report: unknown) => Promise<void>;
};

type Props = {
  error: unknown;
  retry: () => void | Promise<void>;
  /** Nur bei einer einzelnen Seite: „Zurück“ statt „Zurück zum Start“ (ScreenError) */
  onBack?: () => void;
  reporting: ErrorReporting;
};

type SendState = 'idle' | 'sending' | 'sent' | 'failed';

/** Startadresse der Web-App, z. B. „/app/“ oder „/“ */
const webStart = () => `${webBase()}/`;

/**
 * Zurück zum Start (Daria, 27.10.2026): baut die App neu auf und öffnet den Start-Screen.
 * Der leitet je nach Anmeldung in den Feed oder ins Onboarding.
 * Web lädt die Seite neu und holt dabei auch eine neue Version. Die Android-App startet ihr JavaScript neu.
 */
async function goToStart(retry: Props['retry']) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.replace(webStart());
    return;
  }
  try {
    await Updates.reloadAsync();
  } catch {
    // Expo Go und Entwicklung: kein Neustart möglich, also nur Navigation zurücksetzen
    router.replace('/');
    await retry();
  }
}

/**
 * Im Web fehlt nach einem Deploy ein Teil der alten Version: Der offene Tab lädt Code, den es auf dem Server
 * nicht mehr gibt (Fehlerbericht vom 27.10.2026, „Requiring unknown module“). Neu laden holt die neue Version.
 */
const STALE_WEB_BUILD = /Requiring unknown module|Loading module .* failed/;
const RELOAD_KEY = 'kiez-neu-geladen';

/**
 * Neu laden mit frischer Startseite (01.12.2026, Visitenkarte am iPhone nach einem Deploy, zwei Fehlerberichte mit
 * demselben alten Bündel). Ein Zusatz `_v` in der Adresse umgeht eine zwischengespeicherte Startseite;
 * public/start.js nimmt ihn beim Start wieder weg. Dazu liefert web-app/vercel.json die Startseite mit `no-cache`.
 */
const RELOAD_PARAM = '_v';
function reloadFresh() {
  const url = new URL(window.location.href);
  url.searchParams.set(RELOAD_PARAM, String(Date.now()));
  window.location.replace(url.toString());
}

/** Fehler einer veralteten Web-Version: Ein Teil der App liegt nach einem Deploy nicht mehr auf dem Server */
function isStaleBuild(error: unknown): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const message = error instanceof Error ? error.message : String(error);
  return STALE_WEB_BUILD.test(message);
}

/**
 * Höchstens einmal pro Minute neu laden, damit ein echter Fehler nicht in einer Schleife endet. Läuft im Effekt, nicht
 * beim Rendern (01.12.2026): React rendert die Fehlerseite teils zweimal und verwirft das erste Mal. Der Merker aus dem
 * verworfenen Rendern sperrte dann das Neuladen, und die Fehlerseite blieb stehen.
 */
function mayReload(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  return true;
}

/**
 * Absturz einer einzelnen Seite (Daria, 01.12.2026: „kommt error und was noch nerviger ist, ich kann nicht zurück“).
 * Der Stack in src/app/_layout.tsx fängt jeden Screen einzeln ab (`unstable_screenErrorBoundary`). So bleiben
 * Seitenleiste und Verlauf stehen: „Zurück“ und der Zurück-Knopf des Browsers führen auf die Seite davor.
 */
export function ScreenError(props: Omit<Props, 'onBack'>) {
  const goBack = useGoBack();
  // Dieselbe Seite mit anderer Adresse (z. B. der nächste Post): neu versuchen statt die alte Fehlerseite zu zeigen
  const pathname = usePathname();
  const crashedAt = useRef(pathname);
  const { retry } = props;
  useEffect(() => {
    if (pathname !== crashedAt.current) void retry();
  }, [pathname, retry]);
  return (
    <SafeAreaProvider>
      <ErrorContent {...props} onBack={goBack} />
    </SafeAreaProvider>
  );
}

/**
 * Fehler-Screen mit Fehlerbericht (Daria, 2026-10-25). Expo Router zeigt ihn über `ErrorBoundary`
 * in src/app/_layout.tsx, wenn ein Screen beim Rendern abstürzt.
 *
 * Der Screen nutzt nur React-Native-Bausteine und Tokens, keine App-Komponenten und keinen Store,
 * da der Fehler auch aus diesen kommen kann. So bleibt er selbst dann stehen.
 */
export function ErrorScreen(props: Omit<Props, 'onBack'>) {
  // Eigener Provider, da die ErrorBoundary über dem SafeAreaProvider des Layouts liegt
  return (
    <SafeAreaProvider>
      <ErrorContent {...props} />
    </SafeAreaProvider>
  );
}

function ErrorContent({ error, retry, onBack, reporting }: Props) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const [comment, setComment] = useState('');
  const [state, setState] = useState<SendState>('idle');
  const [details, setDetails] = useState(false);
  const [focused, setFocused] = useState(false);
  const stale = isStaleBuild(error);
  /**
   * Ohne Netz (Prüfung Kalender, 2026-12-29): Ein Teil der App ließ sich nicht laden, weil das Netz fehlt, nicht weil
   * es eine neue Version gibt. Neu laden zeigte dann die Fehlerseite des Browsers. Stattdessen steht der Hinweis da,
   * und sobald das Netz zurück ist, lädt die Seite von selbst neu.
   */
  const offline = stale && typeof navigator !== 'undefined' && navigator.onLine === false;
  const [reloading, setReloading] = useState(stale && !offline);
  useEffect(() => {
    if (!stale) return;
    if (offline) {
      window.addEventListener('online', reloadFresh);
      return () => window.removeEventListener('online', reloadFresh);
    }
    if (mayReload()) reloadFresh();
    else setReloading(false);
  }, [stale, offline]);
  // Ganze App abgestürzt (01.12.2026): Der Zurück-Knopf des Browsers ändert nur die Adresse, die Fehlerseite bliebe
  // stehen. Bei einem Schritt im Verlauf rendert die App die neue Adresse noch einmal.
  useEffect(() => {
    if (onBack || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const again = () => void retry();
    window.addEventListener('popstate', again);
    return () => window.removeEventListener('popstate', again);
  }, [onBack, retry]);
  const report = () => reporting.build(error, comment);

  const send = async () => {
    setState('sending');
    try {
      await reporting.send(report());
      setState('sent');
    } catch {
      setState('failed');
    }
  };

  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;

  if (offline) {
    return (
      <View style={[styles.screen, styles.content, { paddingHorizontal: gutter, paddingTop: insets.top + space[48] }]}>
        <Text style={styles.body}>Keine Verbindung. Prüfe Dein Internet und versuche es noch mal.</Text>
        <Pressable style={styles.link} onPress={reloadFresh} accessibilityRole="button">
          <Text style={styles.linkText}>Noch mal versuchen</Text>
        </Pressable>
      </View>
    );
  }

  if (reloading) {
    return (
      <View style={[styles.screen, styles.content, { paddingHorizontal: gutter, paddingTop: insets.top + space[48] }]}>
        <Text style={styles.body}>Neue Version wird geladen …</Text>
      </View>
    );
  }

  return (
    <FieldScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingTop: insets.top + space[48], paddingBottom: insets.bottom + space[32] }]}
    >
      <Text style={styles.title} accessibilityRole="header">
        Hier ist etwas schiefgelaufen.
      </Text>
      <Text style={styles.body}>Sende uns den Fehlerbericht. So finden wir den Fehler schneller.</Text>

      {state === 'sent' ? (
        <Text style={[styles.body, styles.confirmation]}>Danke! Der Fehlerbericht ist bei uns angekommen.</Text>
      ) : (
        <>
          <TextInput
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            // Aktives Feld mit lila Rand (Daria, 2026-11-09)
            style={[styles.field, focused && styles.fieldFocused]}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={color.accent.focus}
            value={comment}
            onChangeText={setComment}
            placeholder={t('Was hast Du gerade gemacht? (freiwillig)')}
            placeholderTextColor={color.text.placeholder}
            multiline
            maxLength={1000}
            editable={state !== 'sending'}
          />
          <Pressable
            style={[styles.button, styles.primary, state === 'sending' && styles.busy]}
            onPress={send}
            disabled={state === 'sending'}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>{state === 'sending' ? 'Wird gesendet …' : 'Fehlerbericht senden'}</Text>
          </Pressable>
          {state === 'failed' ? (
            <>
              <Text style={[styles.body, styles.error]}>Der Bericht ist nicht angekommen. Sende ihn per E-Mail.</Text>
              <Pressable style={[styles.button, styles.secondary]} onPress={() => reporting.mail(report())} accessibilityRole="button">
                <Text style={styles.secondaryText}>Per E-Mail senden</Text>
              </Pressable>
            </>
          ) : null}
        </>
      )}

      <Pressable style={[styles.button, styles.secondary]} onPress={onBack ?? (() => goToStart(retry))} accessibilityRole="button">
        <Text style={styles.secondaryText}>{onBack ? 'Zurück' : 'Zurück zum Start'}</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => retry()} accessibilityRole="button">
        <Text style={styles.linkText}>Noch mal versuchen</Text>
      </Pressable>

      <Pressable style={styles.link} onPress={() => setDetails(!details)} accessibilityRole="button">
        <Text style={styles.linkText}>{details ? 'Details ausblenden' : 'Details anzeigen'}</Text>
      </Pressable>
      {details ? (
        <Text style={styles.detail} selectable>
          {String(stack ?? message).slice(0, 1500)}
        </Text>
      ) : null}
    </FieldScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  /**
   * flex-col mit linker Linie (Flex-Regel, Daria, 2026-12-03/07): Die Fehlerseite ist ein Formular, keine Bühne, deshalb
   * stehen Titel, Text, Feld und Knöpfe links an einer Kante. Rand aus `usePageGutter()` wie auf jeder Seite. Bewusst
   * schmaler: höchstens so breit wie der schmale Rahmen der App (`WEB_MAX_WIDTH`), mittig im Fenster, da die
   * Fehlerseite ohne den Rahmen der App steht und eine Lesezeile über die ganze Fensterbreite nicht lesbar wäre.
   */
  content: { gap: space[12], width: '100%', maxWidth: WEB_MAX_WIDTH, alignSelf: 'center' },
  title: { ...text.headline, color: color.text.primary },
  body: { ...text.body, color: color.text.secondary },
  confirmation: { color: color.accent.confirmation, marginTop: space[8] },
  error: { color: color.accent.error },
  field: {
    ...text.body,
    color: color.text.primary,
    borderWidth: 1,
    borderColor: color.line.hairline,
    borderRadius: radius.md,
    padding: space[12],
    minHeight: 88,
    marginTop: space[8],
    textAlignVertical: 'top',
  },
  // Kräftigerer Rand; das Innere rückt um die Differenz ein, damit nichts springt
  fieldFocused: { borderWidth: 2, borderColor: color.accent.focus, padding: space[12] - 1 },
  // Eigene Knöpfe statt Button (2026-11-30): Die Fehlerseite muss auch stehen, wenn Store, Texte oder Bereiche
  // abgestürzt sind. Button hängt an all dem.
  button: { borderRadius: radius.md, paddingVertical: space[12], paddingHorizontal: space[20], alignItems: 'center' },
  primary: { backgroundColor: color.accent.primary },
  busy: { opacity: 0.6 },
  primaryText: { ...text.buttonDarkOnLight, color: color.text.onAccent },
  secondary: { borderWidth: 1, borderColor: color.line.hairline },
  secondaryText: { ...text.buttonLightOnDark, color: color.text.primary },
  // Textlink: so breit wie seine Beschriftung, an der linken Linie, damit die Tippfläche nicht über die ganze Zeile reicht
  link: { alignSelf: 'flex-start', paddingVertical: space[8] },
  linkText: { ...text.body, color: color.text.primary, textDecorationLine: 'underline' },
  detail: { ...text.small, color: color.accent.error },
}));
