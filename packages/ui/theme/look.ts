// Look der App, wählbar unter Dein Konto › Look (Daria, 2026-11-25: „als Look-Option in den Einstellungen“).
// „Kiez“ ist das eigene Design, Standard für alle. Seit 2026-11-29 in der Fassung „Klartext“ (Daria: „Klartext ist
// eine Weiterentwicklung von Kiez“): weißer Grund, Tinte als einzige Bedienfarbe, handgezeichnete Formen in Tinte,
// Darias Icons als Linie, Senf als Marker. Die dunkle Fassung steht im Git-Verlauf vor diesem Wechsel.
// „Light-Modus“ (Daria, 2026-11-25: „das cleane Design, gleiche UI“, Name „einfach Light-Modus“): dieselbe Bedienung und
// derselbe Aufbau, heller Grund, die bunten Akzente leicht angepasst. Löst den alten Look „Fashionable“ ab (Git-Tag
// `fashionable-archiv`).
// „Mono“ (Daria, 2026-11-25: „noch cleaner, überwiegend schwarz-weiß mit dem anderen Set an Icons“, „ohne
// handgezeichnete Elemente“): baut auf dem Light-Modus auf, Schwarz als einzige Bedienfarbe, Linien-Icons, glatte Formen.
// Light-Modus vorerst ausgeblendet (Daria, 2026-11-25: „Light theme out for now, doesn't rly work, but don't delete
// the Code“): nicht in der Auswahl, eine gespeicherte Wahl fällt auf Kiez zurück. Der Link `?look=light` zeigt ihn zum
// Testen weiter, aber nur für diesen Aufruf. Wieder anbieten: `offered` in `looks` auf true setzen.
// Wechsel ohne Neustart (Daria, 2026-11-30: „nicht komplett neu lädt sondern vlt Elemente einzeln“): Look und
// Erscheinungsbild stehen in `appLook`, das beim Wechsel an Ort und Stelle neu gefüllt wird. tokens.ts füllt dann seine
// Farben und Rollen neu, `themed` (tokens.ts) baut die Stylesheets beim nächsten Lesen neu, und `useLook` zeichnet jede
// Seite neu. Scrollstand, Entwürfe und offene Ansichten bleiben. Gespeichert im Web in localStorage (Link
// `?look=light|mono|kiez` wählt vor), auf iOS und Android in SecureStore, das sich beim Start synchron lesen lässt.
import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type Look = 'kiez' | 'light' | 'mono';

/** Auswahl unter Dein Konto › Look */
const allLooks: { code: Look; name: string; description: string; offered: boolean }[] = [
  { code: 'kiez', name: 'Kiez', description: 'Klartext: Tinte auf Weiß, von Hand gezeichnet', offered: true },
  { code: 'light', name: 'Light-Modus', description: 'Hell, mit bunten Akzenten', offered: false },
  { code: 'mono', name: 'Mono', description: 'Schwarz-weiß, schlichte Icons', offered: true },
];
export const looks = allLooks.filter((l) => l.offered);
/** Name des aktiven Looks, auch eines ausgeblendeten, der über den Link offen ist */
export const lookName = (code: Look) => allLooks.find((l) => l.code === code)?.name;
const isOffered = (v: unknown): v is Look => looks.some((l) => l.code === v);

// `let`: Eine App mit eigener Wahl (`keepOwnLook`, Kalender) liest und speichert unter eigenen Schlüsseln
let KEY = 'kiez-look';
const isLook = (v: unknown): v is Look => v === 'kiez' || v === 'light' || v === 'mono';
let defaultLook: Look = 'kiez';

function readLook(): Look {
  if (Platform.OS !== 'web') {
    try {
      const saved = SecureStore.getItem(KEY);
      if (isOffered(saved)) return saved;
    } catch {}
    return defaultLook;
  }
  if (typeof window === 'undefined') return defaultLook;
  try {
    const fromLink = new URLSearchParams(window.location.search).get('look');
    if (isLook(fromLink)) {
      // Ausgeblendete Looks nur für diesen Aufruf, ohne sie zu speichern
      if (isOffered(fromLink)) window.localStorage.setItem(KEY, fromLink);
      return fromLink;
    }
    const saved = window.localStorage.getItem(KEY);
    if (isOffered(saved)) return saved;
  } catch {}
  return defaultLook;
}

/**
 * Erscheinungsbild von Kiez: hell oder dunkel (Entwurf „Kiez bei Nacht“, Daria, 2026-11-30: „dark mode in Kiez“,
 * „Hintergrund darf etwas grainy sein“). Im Web wählt der Link `?erscheinung=dunkel|hell|system` vor und wird
 * gespeichert; `system` folgt dem Gerät, auch wenn es während der Nutzung umschaltet.
 * Voreinstellung ohne gespeicherte Wahl: dunkel, unabhängig vom Gerät (Daria, 2026-12-10: „Kiez-Look Dark als
 * Default“). Wer schon gewählt hat, behält die Wahl.
 */
export type Shade = 'hell' | 'dunkel' | 'system';
let SHADE_KEY = 'kiez-erscheinung';
const isShade = (v: unknown): v is Shade => v === 'hell' || v === 'dunkel' || v === 'system';
const DEFAULT_SHADE: Shade = 'dunkel';
let defaultShade: Shade = DEFAULT_SHADE;

function readShade(): Shade {
  return savedShade() ?? defaultShade;
}

/** Gespeicherte Wahl oder Link `?erscheinung=`; ohne beides undefined */
function savedShade(): Shade | undefined {
  if (Platform.OS !== 'web') {
    try {
      const saved = SecureStore.getItem(SHADE_KEY);
      if (isShade(saved)) return saved;
    } catch {}
    return undefined;
  }
  if (typeof window === 'undefined') return undefined;
  try {
    const fromLink = new URLSearchParams(window.location.search).get('erscheinung');
    if (isShade(fromLink)) {
      window.localStorage.setItem(SHADE_KEY, fromLink);
      return fromLink;
    }
    const saved = window.localStorage.getItem(SHADE_KEY);
    if (isShade(saved)) return saved;
  } catch {}
  return undefined;
}

/**
 * Eigene Voreinstellung einer App, solange niemand gewählt hat; speichert nichts. Der Kalender startet hell wie seine
 * Entwürfe (Blatt F, Maria 2026-12-28), KiezCoins bleibt bei `DEFAULT_SHADE`.
 */
export function preferShade(next: Shade) {
  if (savedShade() === undefined && appLook.shade !== next) apply(derive(appLook.look, next));
}

/**
 * Kiez glatt: Farben und Schriften von Kiez, aber Formen ohne Handzeichnung und ohne Tintenrand (Knöpfe, Switch, Felder
 * als ruhige Flächen wie in Mono). So sind die Entwürfe des Kalenders gezeichnet (Blätter F, G, H, M, abgenommen von
 * Maria 2026-12-28; Handanmutung dort bewusst weggelassen). Setzt nur eine App für sich über `keepOwnLook`, KiezCoins
 * bleibt handgezeichnet. Mono und Light ändern sich nicht.
 */
let smoothKiez = false;

/**
 * Eigene Wahl von Look und Erscheinungsbild für eine App neben KiezCoins (Kalender, 2026-12-29). Im Web teilen sich
 * beide Apps einen Ursprung (app.kiezcoins.de) und damit localStorage: Wer in KiezCoins Mono gewählt hat, sah sonst auch
 * den Kalender in Mono statt in Kiez wie in seinen Entwürfen. Mit eigenen Schlüsseln (`<app>-look`,
 * `<app>-erscheinung`) startet die App mit ihrer Voreinstellung, bis man in ihr selbst wählt. `setLook` und `setShade`
 * speichern dann ebenfalls dort. Auf dem Handy hat jede App ohnehin ihren eigenen Speicher.
 */
export function keepOwnLook(app: string, own: { look: Look; shade: Shade; smooth?: boolean }) {
  KEY = `${app}-look`;
  SHADE_KEY = `${app}-erscheinung`;
  defaultLook = own.look;
  defaultShade = own.shade;
  smoothKiez = !!own.smooth;
  // Einmal anwenden, alles zusammen: Im Web läuft der Wechsel über eine View Transition und damit später. Zwei Aufrufe
  // nacheinander würden beide vom alten Stand aus rechnen.
  apply(derive(readLook(), readShade()));
}

/** Auswahl unter Dein Konto › Look, nur für Kiez */
export const shades: { code: Shade; name: string }[] = [
  { code: 'hell', name: 'Hell' },
  { code: 'dunkel', name: 'Dunkel' },
  { code: 'system', name: 'Wie das Gerät' },
];
/** Der gewählte Look und was daraus folgt */
type ActiveLook = {
  look: Look;
  shade: Shade;
  /** Kiez in der Fassung Klartext (Daria, 2026-11-29) */
  isKlartext: boolean;
  /** Heller Grund: alle Looks, seit Klartext auch Kiez (2026-11-29) */
  isLight: boolean;
  /** Kiez bei Nacht: Klartext auf dunklem Grund. Nur Kiez hat eine dunkle Fassung. */
  isDark: boolean;
  /** Mono: schwarz-weiß mit Linien-Icons */
  isMono: boolean;
  /**
   * Handgezeichnete Formen (Knöpfe, Schalter, Reiter) und schräge Karten. In Mono glatt und gerade (Daria, 2026-11-25:
   * „bitte ohne handgezeichnete Elemente“). Ebenso Kiez glatt im Kalender (`keepOwnLook` mit `smooth`).
   */
  handDrawn: boolean;
  /** Für BlurView, Systemglas und Statusleiste: hell auf hellem Grund, dunkel bei Nacht */
  scheme: 'dark' | 'light';
};

function derive(look: Look, shade: Shade): ActiveLook {
  const isKlartext = look === 'kiez';
  const isLight = look === 'light' || look === 'mono' || isKlartext;
  const isDark = isKlartext && (shade === 'dunkel' || (shade === 'system' && Appearance.getColorScheme() === 'dark'));
  const isMono = look === 'mono';
  return { look, shade, isKlartext, isLight, isDark, isMono, handDrawn: !isMono && !(isKlartext && smoothKiez), scheme: isLight && !isDark ? 'light' : 'dark' };
}

/**
 * Der aktive Look. Ein Objekt, das beim Wechsel an Ort und Stelle neu gefüllt wird: Werte nie beim Laden eines Moduls
 * herauskopieren, sondern beim Zeichnen lesen (`appLook.isMono`), sonst bleiben sie auf dem alten Look stehen.
 */
export const appLook: ActiveLook = derive(readLook(), readShade());

// Wechsel: erst füllen die Tokens ihre Werte neu (`beforeChange`), dann zeichnen die Seiten neu (`listeners`)
let version = 0;
const beforeChange: (() => void)[] = [];
const listeners = new Set<() => void>();
/** Zählt die Wechsel. Stylesheets und Zwischenspeicher bauen neu, sobald sich die Zahl ändert. */
export const lookVersion = () => version;
/** tokens.ts füllt hier seine Farben neu, bevor eine Seite neu zeichnet */
export function onLookChange(refill: () => void) {
  beforeChange.push(refill);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Zeichnet die Komponente neu, wenn der Look wechselt. Jede Seite (Route) ruft es auf, ebenso Komponenten mit `memo`
 * und solche, die Farben in `useMemo` oder `useRef` halten. Gibt die Zahl der Wechsel zurück, z. B. für `extraData`
 * einer Liste oder als Abhängigkeit von `useMemo`.
 */
export function useLook() {
  return useSyncExternalStore(subscribe, lookVersion, lookVersion);
}

function apply(next: ActiveLook) {
  const same = (Object.keys(next) as (keyof ActiveLook)[]).every((k) => next[k] === appLook[k]);
  if (same) return;
  const change = () => {
    Object.assign(appLook, next);
    for (const refill of beforeChange) refill();
    version += 1;
    for (const listener of listeners) listener();
  };
  // Im Web blendet der Browser ruhig vom alten zum neuen Bild über (View Transitions, Dauer in public/index.html).
  // Ohne Unterstützung oder bei „Bewegung reduzieren“ wechselt es sofort.
  const doc = typeof document !== 'undefined' ? (document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown }) : undefined;
  const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (Platform.OS === 'web' && doc?.startViewTransition && !calm) {
    doc.startViewTransition(
      () =>
        new Promise<void>((done) => {
          change();
          // React zeichnet den Wechsel noch in dieser Aufgabe (synchrone Spur von useSyncExternalStore), samt Effekten.
          // Danach steht das neue Bild. Kein requestAnimationFrame: Der Browser hält Frames an, bis das hier fertig ist.
          setTimeout(done, 0);
        }),
    );
    return;
  }
  change();
}

// „Wie das Gerät“ folgt dem Gerät auch während der Nutzung
Appearance.addChangeListener(() => {
  if (appLook.shade === 'system') apply(derive(appLook.look, appLook.shade));
});

/** Glatte Pille für Breite × Höhe, ab `inset` nach innen gerückt: Ersatz für die gezeichneten Formen in Mono */
export function pillPath(width: number, height: number, inset = 0): string {
  const w = Math.max(1, width - 2 * inset);
  const h = Math.max(1, height - 2 * inset);
  const r = Math.min(h, w) / 2;
  const x = inset;
  const y = inset;
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

// Seite hinter der App und Statusleiste der PWA in den Farben des Looks (public/index.html setzt das Kiez-Grau).
// Erst nach der Startanimation, deren Grund in jedem Look dunkel ist (Daria, 2026-11-28); _layout.tsx ruft das mit
// den Tokens auf (`page` in tokens.ts), damit die Farben nur an einer Stelle stehen.
export function paintLookPage(page: {
  ground: string;
  ink: string;
  hover: string;
  selection: { fill: string; text: string };
  /** Griff der Rollbalken im Web, `color.accent.primary` */
  scrollbar: string;
  scheme: 'light' | 'dark';
  grain?: string;
  grainSize?: string;
}) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  // Rollbalken in der Farbe des Looks statt im Grau des Browsers, in beiden Apps und jeder Breite (Daria, 2026-11-28:
  // „Wieder ein Grauton“; Maria, 2026-12-29: „nicht in Grau, sondern in der Farbe, die wir nutzen“). Volle Akzentfarbe:
  // In Klartext, Mono und Nacht ist das die Tinte, halb durchsichtig wäre sie wieder grau. Dünn wie eine Linie des Looks,
  // die Spur bleibt durchsichtig. Gilt auch im dunklen Kiez, dessen Seite sonst public/index.html malt.
  // `scrollbar-color` vererbt sich, deshalb reicht die Angabe an <html>.
  root.setProperty('scrollbar-color', `${page.scrollbar} transparent`);
  root.setProperty('scrollbar-width', 'thin');
  if (!appLook.isLight) return;
  root.backgroundColor = page.ground;
  root.colorScheme = page.scheme;
  root.setProperty('accent-color', page.ink);
  // Tastatur-Fokus in Tinte statt Lila (Daria, 2026-11-29: „Lila als Fokusfarbe hier - sehe keinen Grund“), public/index.html
  root.setProperty('--kc-focus', page.ink);
  // Hover der Textlinks am Desktop in der Fläche aller Links (HoverFill.tsx, Daria, 02.12.2026), public/index.html
  root.setProperty('--kc-hover', page.hover);
  // Markierter Text wie mit Textmarker statt Browser-Blau (Maria, 23.12.2026), `color.selection`, public/index.html
  root.setProperty('--kc-selection', page.selection.fill);
  root.setProperty('--kc-on-selection', page.selection.text);
  if (document.body) {
    document.body.style.backgroundColor = page.ground;
    document.body.style.backgroundImage = page.grain ?? '';
    document.body.style.backgroundSize = page.grainSize ?? '';
    document.body.style.backgroundAttachment = page.grain ? 'fixed' : '';
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page.ground);
  document
    .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
    ?.setAttribute('content', page.scheme === 'dark' ? 'black' : 'default');
}

/** Look speichern und sofort anwenden. Im Web fällt der Parameter `look` im Link dabei weg. */
export function setLook(next: Look) {
  save(KEY, next, 'look');
  apply(derive(next, appLook.shade));
}
/** Erscheinungsbild speichern und sofort anwenden, wie beim Look */
export function setShade(next: Shade) {
  save(SHADE_KEY, next, 'erscheinung');
  apply(derive(appLook.look, next));
}

function save(key: string, value: string, param: string) {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, value);
      const url = new URL(window.location.href);
      if (url.searchParams.has(param)) {
        url.searchParams.delete(param);
        window.history.replaceState(window.history.state, '', url.toString());
      }
    } catch {}
    return;
  }
  SecureStore.setItemAsync(key, value).catch(() => {});
}
