// Fänger für Fehler beim Start auf dem Handy (2026-12-29, Absturz von Build 4 und 5 in TestFlight). Läuft vor allen
// anderen Modulen (index.js, im Browser nicht: index.web.js) und hängt nur an react, react-native und expo-modules-core, damit er selbst nicht am Fehler scheitert.
//
// Ohne ihn bricht ein Fehler beim Start die App ab: expo-updates beendet sie, wenn kein anderes Update bereitliegt
// (ErrorRecovery), und niemand sieht die Meldung. Mit ihm zeigt die App eine ruhige Seite mit der Meldung und den
// ersten Zeilen des Stacks, damit man sie abfotografieren kann, und „Noch einmal versuchen“. Keine Einträge, keine
// persönlichen Daten: nur Fehlertext (gekürzt) und Stack.
const React = require('react');
const { AppRegistry, Pressable, ScrollView, StyleSheet, Text, View } = require('react-native');
// Oben und nicht in try/catch: Metro behandelt require in try als optional
const { requireOptionalNativeModule } = require('expo-modules-core');
const Updates = require('expo-updates');

let shown = null;
const listeners = new Set();
// Erster Fehler, den React oder die App meldet: Stürzt danach die Fehlerseite selbst ab, zeigt der Fänger beide
let firstLogged = null;
const consoleError = console.error;
console.error = (...args) => {
  const error = args.find((a) => a instanceof Error);
  if (error && !firstLogged && !String(args[0]).startsWith('[Startfehler]')) firstLogged = describe(error);
  consoleError(...args);
};

function describe(error) {
  const e = error instanceof Error ? error : new Error(String(error));
  const message = `${e.name}: ${e.message}`.slice(0, 300);
  const stack = String(e.stack ?? '')
    .split('\n')
    .filter((line) => line.trim() && !line.includes(e.message))
    .slice(0, 8)
    .map((line) => line.trim().slice(0, 160))
    .join('\n');
  return { message, stack };
}

function hideSplash() {
  try {
    requireOptionalNativeModule('ExpoSplashScreen')?.hide?.();
  } catch {}
}

/** Fehler festhalten und die Seite zeigen, statt die App abstürzen zu lassen */
function showStartError(error) {
  if (!shown) shown = describe(error);
  if (firstLogged && firstLogged.message !== shown.message) shown = { ...shown, before: firstLogged };
  console.error('[Startfehler]', shown.message, '\n', shown.stack);
  hideSplash();
  listeners.forEach((l) => l());
}

function useShown() {
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    const l = () => setTick((n) => n + 1);
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return shown;
}

function retry() {
  try {
    Updates.reloadAsync().catch(() => {});
  } catch {}
}

function StartError({ error }) {
  return React.createElement(
    View,
    { style: styles.page },
    React.createElement(
      ScrollView,
      { contentContainerStyle: styles.inner },
      React.createElement(Text, { style: styles.title }, 'Der Kalender konnte nicht starten. Mach bitte ein Foto von dieser Seite und schick es uns.'),
      React.createElement(Text, { style: styles.message, selectable: true }, error.message),
      error.stack ? React.createElement(Text, { style: styles.stack, selectable: true }, error.stack) : null,
      error.before ? React.createElement(Text, { style: styles.message, selectable: true }, `Davor: ${error.before.message}`) : null,
      error.before?.stack ? React.createElement(Text, { style: styles.stack, selectable: true }, error.before.stack) : null,
      React.createElement(
        Pressable,
        { onPress: retry, accessibilityRole: 'button', style: styles.button },
        React.createElement(Text, { style: styles.buttonText }, 'Noch einmal versuchen'),
      ),
    ),
  );
}

/** Um die ganze App: fängt Fehler beim Zeichnen und zeigt sonst den Fehler aus `showStartError` */
class Guard extends React.Component {
  constructor(props) {
    super(props);
    this.state = { caught: null };
  }
  static getDerivedStateFromError() {
    return { caught: true };
  }
  componentDidCatch(error) {
    showStartError(error);
  }
  render() {
    const error = this.props.shown ?? (this.state.caught ? shown : null);
    return error ? React.createElement(StartError, { error }) : this.props.children;
  }
}

function Wrapper({ children }) {
  const current = useShown();
  return React.createElement(Guard, { shown: current }, children);
}

// Fehler außerhalb des Zeichnens (Zeitgeber, Ereignisse): schwere Fehler zeigen statt abstürzen, leichte wie bisher
const previous = global.ErrorUtils?.getGlobalHandler?.();
global.ErrorUtils?.setGlobalHandler?.((error, isFatal) => {
  if (isFatal) showStartError(error);
  else previous?.(error, isFatal);
});

AppRegistry.setWrapperComponentProvider(() => Wrapper);
// Bis die App sich selbst anmeldet: Scheitert schon das Laden der Module, bleibt diese Seite und zeigt den Fehler
AppRegistry.registerComponent('main', () => function Waiting() {
  const current = useShown();
  return current ? React.createElement(StartError, { error: current }) : null;
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#EDEBE2' },
  inner: { paddingHorizontal: 24, paddingTop: 96, paddingBottom: 48, gap: 16 },
  title: { fontSize: 17, lineHeight: 24, color: '#1A1A1A' },
  message: { fontSize: 15, lineHeight: 21, color: '#1A1A1A', fontWeight: '600' },
  stack: { fontSize: 12, lineHeight: 17, color: '#4A4A4A', fontFamily: 'Menlo' },
  button: { alignSelf: 'flex-start', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 24, backgroundColor: '#1A1A1A' },
  buttonText: { fontSize: 15, color: '#FFFFFF' },
});

module.exports = { showStartError };
