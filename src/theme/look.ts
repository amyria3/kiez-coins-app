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
// Die Tokens lesen den Look einmal beim Start, da StyleSheet.create die Farben beim Laden festschreibt. Ein Wechsel
// startet die App deshalb neu. Gespeichert im Web in localStorage (Link `?look=light|mono|kiez` wählt vor), auf iOS
// und Android in SecureStore, das sich beim Start synchron lesen lässt.
import { Appearance, DevSettings, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';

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

const KEY = 'kiez-look';
const isLook = (v: unknown): v is Look => v === 'kiez' || v === 'light' || v === 'mono';

function readLook(): Look {
  if (Platform.OS !== 'web') {
    try {
      const saved = SecureStore.getItem(KEY);
      if (isOffered(saved)) return saved;
    } catch {}
    return 'kiez';
  }
  if (typeof window === 'undefined') return 'kiez';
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
  return 'kiez';
}

export const look: Look = readLook();

/** Kiez in der Fassung Klartext (Daria, 2026-11-29) */
export const isKlartext = look === 'kiez';
/** Heller Grund: alle Looks, seit Klartext auch Kiez (2026-11-29) */
export const isLight = look === 'light' || look === 'mono' || isKlartext;
/**
 * Erscheinungsbild von Kiez: hell oder dunkel (Entwurf „Kiez bei Nacht“, Daria, 2026-11-30: „dark mode in Kiez“,
 * „Hintergrund darf etwas grainy sein“). Wie der Look beim Start gelesen, ein Wechsel startet die App neu. Im Web
 * wählt der Link `?erscheinung=dunkel|hell|system` vor und wird gespeichert; `system` folgt dem Gerät.
 */
export type Shade = 'hell' | 'dunkel' | 'system';
const SHADE_KEY = 'kiez-erscheinung';
const isShade = (v: unknown): v is Shade => v === 'hell' || v === 'dunkel' || v === 'system';

function readShade(): Shade {
  if (Platform.OS !== 'web') {
    try {
      const saved = SecureStore.getItem(SHADE_KEY);
      if (isShade(saved)) return saved;
    } catch {}
    return 'hell';
  }
  if (typeof window === 'undefined') return 'hell';
  try {
    const fromLink = new URLSearchParams(window.location.search).get('erscheinung');
    if (isShade(fromLink)) {
      window.localStorage.setItem(SHADE_KEY, fromLink);
      return fromLink;
    }
    const saved = window.localStorage.getItem(SHADE_KEY);
    if (isShade(saved)) return saved;
  } catch {}
  return 'hell';
}

export const shade: Shade = readShade();
/** Auswahl unter Dein Konto › Look, nur für Kiez */
export const shades: { code: Shade; name: string }[] = [
  { code: 'hell', name: 'Hell' },
  { code: 'dunkel', name: 'Dunkel' },
  { code: 'system', name: 'Wie das Gerät' },
];
/** Kiez bei Nacht: Klartext auf dunklem Grund. Nur Kiez hat eine dunkle Fassung. */
export const isDark =
  isKlartext && (shade === 'dunkel' || (shade === 'system' && Appearance.getColorScheme() === 'dark'));

/** Mono: schwarz-weiß mit Linien-Icons */
export const isMono = look === 'mono';
/**
 * Handgezeichnete Formen (Knöpfe, Schalter, Reiter) und schräge Karten. In Mono glatt und gerade (Daria, 2026-11-25:
 * „bitte ohne handgezeichnete Elemente“).
 */
export const handDrawn = !isMono;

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
export function paintLookPage(page: { ground: string; ink: string; scheme: 'light' | 'dark'; grain?: string }) {
  if (!isLight || typeof document === 'undefined') return;
  const root = document.documentElement.style;
  root.backgroundColor = page.ground;
  root.colorScheme = page.scheme;
  root.setProperty('accent-color', page.ink);
  // Tastatur-Fokus in Tinte statt Lila (Daria, 2026-11-29: „Lila als Fokusfarbe hier - sehe keinen Grund“), public/index.html
  root.setProperty('--kc-focus', page.ink);
  if (document.body) {
    document.body.style.backgroundColor = page.ground;
    if (page.grain) document.body.style.backgroundImage = page.grain;
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page.ground);
  document
    .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
    ?.setAttribute('content', page.scheme === 'dark' ? 'black' : 'default');
}

/** Look speichern und die App neu starten. Im Web fällt der Parameter `look` im Link dabei weg. */
export const setLook = (next: Look) => saveAndRestart(KEY, next, 'look');
/** Erscheinungsbild speichern und die App neu starten, wie beim Look */
export const setShade = (next: Shade) => saveAndRestart(SHADE_KEY, next, 'erscheinung');

async function saveAndRestart(key: string, value: string, param: string) {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, value);
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    window.location.replace(url.toString());
    return;
  }
  await SecureStore.setItemAsync(key, value);
  try {
    await Updates.reloadAsync();
  } catch {
    // Entwicklung ohne expo-updates
    if (__DEV__) DevSettings.reload();
  }
}
