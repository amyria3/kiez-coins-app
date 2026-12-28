// Ergänzt app.json. Zwei Aufgaben:
//
// 1. Web-App unter einem Unterpfad: Den Pfad setzt `npm run build:website` über EXPO_WEB_BASE_URL, nur für den
//    Web-Build. So bleiben Expo Go und die Android-App unberührt. Derselbe Pfad steht in public/index.html und
//    public/manifest.json.
//    Web-App in einem Stück (12.11.2026): Expo Router teilt den Web-Build sonst in eine Datei pro Screen, die erst
//    beim ersten Öffnen nachlädt. Nach jedem Deploy gibt es die Dateien der alten Version nicht mehr (404). Eine offene
//    App stürzte dann beim ersten Öffnen eines neuen Screens ab und lud sich neu (ErrorScreen, „Neue Version wird
//    geladen“), für Nutzer:innen ein zufälliges Neuladen. Ohne Nachladen läuft die alte Version einfach weiter.
//    Nur im Web-Build gesetzt, damit sich der Fingerabdruck der Android-App nicht ändert (sonst neue APK).
//
// 2. Kalender als eigene App (Maria Arkadieff, 2026-12-28, „zwei Apps, eine Datenbank“): Mit APP_VARIANT=kalender
//    entsteht aus demselben Code die Kalender-App mit eigenem Namen, eigener App-ID, eigenem EAS-Projekt und eigenen
//    Bildschirmen aus src/kalender/ statt src/app/. Ohne APP_VARIANT bleibt die Konfiguration von KiezCoins Byte für
//    Byte gleich, also auch ihr Fingerabdruck für Updates.
const KALENDER = {
  // Name und App-ID wählt Maria (Stand 28.12.2026 offen). Die App-ID ist nach dem Anlegen bei Apple nicht mehr änderbar.
  name: 'Kalender',
  slug: 'kiezcoins-kalender',
  scheme: 'kiezcoins-kalender',
  bundleIdentifier: 'de.kiezcoins.kalender',
  // EAS-Projekt der Kalender-App; bis es angelegt ist, baut sie nur lokal und im Web, ohne Updates
  projectId: process.env.KALENDER_EAS_PROJECT_ID,
};

// Pakete, die nur KiezCoins braucht: NFC für die Digitale Visitenkarte, die Mitteilungs-Erweiterung fürs Profilbild im
// Chat (eigene App-Gruppe und eigenes Signierprofil)
const NUR_KIEZCOINS = ['react-native-nfc-manager', '@pierrecapo/expo-notification-service-extension'];

function pluginName(plugin) {
  return Array.isArray(plugin) ? plugin[0] : plugin;
}

function kalender(config) {
  const plugins = (config.plugins ?? [])
    .filter((plugin) => !NUR_KIEZCOINS.includes(pluginName(plugin)))
    .map((plugin) => {
      const [name, props] = Array.isArray(plugin) ? plugin : [plugin, undefined];
      return name === 'expo-router' ? [name, { ...props, root: './src/kalender' }] : plugin;
    });
  const { projectId } = KALENDER;
  const { appExtensions: _ext, ...iosBuild } = config.extra?.eas?.build?.experimental?.ios ?? {};
  return {
    ...config,
    name: KALENDER.name,
    slug: KALENDER.slug,
    scheme: KALENDER.scheme,
    ios: { ...config.ios, bundleIdentifier: KALENDER.bundleIdentifier },
    android: { ...config.android, package: KALENDER.bundleIdentifier, googleServicesFile: undefined },
    updates: projectId ? { ...config.updates, url: `https://u.expo.dev/${projectId}` } : { enabled: false },
    plugins,
    extra: {
      ...config.extra,
      appVariant: 'kalender',
      eas: projectId ? { projectId, build: { experimental: { ios: iosBuild } } } : {},
    },
  };
}

module.exports = ({ config }) => {
  const variant = process.env.APP_VARIANT === 'kalender' ? kalender(config) : config;
  const baseUrl = process.env.EXPO_WEB_BASE_URL;
  if (!baseUrl) return variant;
  const plugins = (variant.plugins ?? []).map((plugin) => {
    const [name, props] = Array.isArray(plugin) ? plugin : [plugin, undefined];
    return name === 'expo-router' ? [name, { ...props, asyncRoutes: { web: false } }] : plugin;
  });
  return { ...variant, plugins, experiments: { ...variant.experiments, baseUrl } };
};
