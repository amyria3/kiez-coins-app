import { useLayoutEffect, useSyncExternalStore } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

import { BROAD_FROM, WIDE_FROM, gapsFor, widthClassOf, type Gaps, type WidthClass } from './gap';

/**
 * Größte Breite der App im Browser. Breitere Fenster zeigen die App mittig in dieser Breite,
 * wie auf einem Telefon. Muss zu `max-width` von `#root` in `public/index.html` passen.
 */
export const WEB_MAX_WIDTH = 480;

/**
 * Größte Breite der öffentlichen Seiten im Browser (Daria, 2026-11-28): die Digitale Visitenkarte für Gäste unter
 * `s/[slug]/visitenkarte`. Hauptspalte 620 px, Abstand 40 px, rechte Spalte 340 px, außen je 40 px, wie die
 * Desktop-Fassung der App und kiezcoins.de/s/<kurzname>. Ab `WEB_WIDE_FROM` stehen Karte und Knöpfe nebeneinander.
 */
export const WEB_WIDE_MAX_WIDTH = 1080;
export const WEB_WIDE_FROM = 1040;
/** Klasse an `<html>`, die `#root` in `public/index.html` die volle Breite gibt */
const WIDE_CLASS = 'kc-breit';

const isWideWeb = () =>
  Platform.OS === 'web' && typeof document !== 'undefined' && document.documentElement.classList.contains(WIDE_CLASS);

/** Wer wissen will, ob gerade eine breite Seite offen ist (Desktop-Rahmen in _layout.tsx), hört hier mit */
const wideListeners = new Set<() => void>();
const notifyWide = () => wideListeners.forEach((l) => l());
const subscribeWide = (l: () => void) => {
  wideListeners.add(l);
  return () => wideListeners.delete(l);
};

/**
 * Gibt der App im Browser die volle Breite, solange die Seite offen ist. `public/index.html` setzt die Klasse schon vor
 * dem Laden, damit die Seite nicht erst schmal erscheint; beim Verlassen fällt die App auf `WEB_MAX_WIDTH` zurück.
 */
export function useWideWeb() {
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.classList.add(WIDE_CLASS);
    notifyWide();
    return () => {
      document.documentElement.classList.remove(WIDE_CLASS);
      notifyWide();
    };
  }, []);
}

/**
 * Desktop-Fassung (Daria, 2026-11-28, Variante B aus dem Entwurf „KiezCoins am Desktop“): Ab `DESKTOP_FROM` Fensterbreite
 * steht links eine Seitenleiste statt der Tab-Leiste unten, der Inhalt hat eine feste Lesebreite von
 * `DESKTOP_CONTENT_WIDTH`. Ab `DESKTOP_WIDE_FROM` gibt es die rechte Spalte, ab `DESKTOP_LABELS_FROM` zeigt die Seitenleiste die Namen neben den Icons. Breite öffentliche
 * Seiten (`useWideWeb`) haben ihren eigenen Aufbau und keine Seitenleiste.
 */
export const DESKTOP_FROM = WIDE_FROM;
export const DESKTOP_WIDE_FROM = BROAD_FROM;
/** Ab hier stehen zwei Flächen nebeneinander (Chats, Post-Detail) */
export const DESKTOP_TWO_PANE_FROM = 1000;
export const DESKTOP_CONTENT_WIDTH = 620;
/**
 * Lesebreite der Seiten mit zentriertem Inhalt (Menü, Konto, Einstellungen, Rechtliches), wenn sie keine eigene Breite
 * melden. In 620 px liefen die Zeilen zu weit auseinander (Maria, 2026-12-21: „die mittlere Spalte in dieser Ansicht
 * … zu breit“, dann zu 520: „Kann immer noch deutlich schmaler sein“): Die Mitte bleibt schmaler, die Luft links und
 * rechts vom Block wächst.
 */
export const DESKTOP_MENU_WIDTH = 420;
/**
 * Vorlage „Ablauf“: Schritte ohne Seitenleiste (Onboarding, Anmelden) stehen am Desktop in einer Spalte so breit wie
 * eine Knopfspalte (320, `COLUMN_WIDTH` in Button.tsx), mittig im Fenster. Feld, Knöpfe, Hinweise und Links bilden so
 * einen Block mit einer Kante (Maria Arkadieff, 2026-12-28, Anmelden: „wieso überhaupt ist dieser Stapel hier so irre
 * breit?“, „Bitte zentral“). In der Breite der Spalte (620) standen Feld und Links 572 breit, die Knöpfe 320 links
 * darunter. Der Wert zählt den Seitenrand (24) beidseitig mit, weil ohne Seitenleiste der Rahmen ihn nicht abzieht.
 */
export const DESKTOP_FLOW_WIDTH = 320 + 2 * 24;
/** Breite des Feeds ab `DESKTOP_WIDE_FROM`: Platz für zwei Spalten Posts. Ab `FEED_WALL_FROM` gemessener Breite stehen sie nebeneinander. */
export const FEED_WALL_WIDTH = 900;
/** Desktop: Breite der Umschalter oben im Feed. Der Tagesstapel darunter ist genauso breit (Daria, 2026-11-29: „breite angleichen“). */
export const DESKTOP_SWITCH_WIDTH = 460;
/**
 * Innenrand jeder Zeile im Feed (16). Ausnahme zur Flex-Regel „der Container gibt den Rand“ (Daria, 2026-12-03/07),
 * notwendig: Zeilen im Feed laufen bis an den Rand der Liste, damit Umschalter und Kartenreihen seitlich wischen und
 * Flächen wie der Kalender bis zur Kante reichen. Der Rand sitzt deshalb in der Zeile, nicht in der Liste. Jede Zeile
 * nimmt diesen Wert, keine eigene Zahl; Seiten, die solche Bauteile einbetten, rechnen mit ihm (`gutter - FEED_INSET`).
 */
export const FEED_INSET = 16;
/**
 * Desktop: Breite des Tages in der Routine, samt Umschalter darüber (Daria, 2026-11-30: „Die Spalte mit dem Tag kann
 * locker 40% schmaler werden“, ohne offenes Formular „mind. bisschen“): so schmal, wie die Kopfzeile des Tages es
 * zulässt. Datum in zwei Zeilen, beide Pfeile und „Tag | Monat“ brauchen knapp 392 px; 400 liegt im 8er-Raster, gut
 * 13 % weniger als die Umschalter im Feed. Schmaler bräche „Monat“ ab.
 * Maria, 2026-12-21: „In diesem Layout: Das Zentrum mehr Platz“. Seit die Karten mit der Fensterhöhe wachsen, wirkte die
 * Spalte mit 400 zu schmal: jetzt 480 (8er-Raster, gut 20 % mehr). Die Außenleisten bleiben 336.
 * Die Zahl ist die Breite des Inhalts: Umschalter, Tageskopf, Karten und Stapel stehen in dieser einen Spalte
 * (`routineColumn` in feedStyles.ts), jede Zeile bringt ihre 16 Rand mit. Die Spalte der Mitte meldet dazu 2 × Seitenrand.
 */
export const DESKTOP_DAY_WIDTH = 480;
/** Desktop: Breite des Tages, solange „Neue Erinnerung“ daneben steht: 40 % schmaler als die Umschalter im Feed */
export const DESKTOP_DAY_COMPOSE_WIDTH = Math.round(DESKTOP_SWITCH_WIDTH * 0.6);
export const FEED_WALL_FROM = 620;
/**
 * Größte Breite eines Posts samt Rand (Daria, 2026-11-29: „Der Post darf auf diesem Format etwas kleiner sein“). Ein
 * Textblatt setzt Schrift und Ränder im Verhältnis zu seiner Breite, damit es überall gleich umbricht. In der einen
 * Spalte zwischen Handy und Wand wuchs es deshalb auf fast 600 px mit sehr großer Schrift. So steht ein Post auf jeder
 * Breite höchstens so groß wie auf dem größten Handy und wie in der Wand.
 */
export const FEED_POST_MAX_WIDTH = 452;
/**
 * Größte Breite eines Textblatts im Schreibfeld (2026-12-01): so breit wie das Blatt im größten Post, ohne den Rand
 * von 2 × 16 px. Am Desktop wuchs das Blatt sonst auf die ganze Spalte, mit über 30 px Schrift, und ragte unten aus
 * dem Fenster. Schrift und Ränder wachsen mit der Breite, das Blatt bricht also genau wie später im Feed um.
 */
export const SHEET_EDITOR_MAX_WIDTH = FEED_POST_MAX_WIDTH - 32;
/**
 * Größte Breite der Desktop-Fassung ab `DESKTOP_WIDE_FROM`: Seitenleiste, Inhalt und rechte Spalte. Breitere Fenster
 * zeigen das Raster mittig (Designprinzipien 2026-11-29). Bei 1440 px hat der Feed zwei Spalten Posts von je 358 px.
 */
export const DESKTOP_FRAME_MAX = 1440;
/**
 * Außenleisten gleich breit (Daria, 2026-11-29: „wäre es nicht logisch, die Außenleisten (ganz links und ganz rechts)
 * gleich groß zu machen?“): Seitenleiste links und rechte Spalte samt ihren Rändern sind je 336 px breit. Die Mitte
 * nimmt den Rest und zieht sich zusammen, wenn Platz fehlt.
 */
export const DESKTOP_SIDE_WIDTH = 336;
/** Rechte Spalte: Inhalt ohne den Abstand zur Mitte (24) und den Rand zum Fenster (48), ab `DESKTOP_WIDE_FROM` */
export const DESKTOP_ASIDE_WIDTH = DESKTOP_SIDE_WIDTH - 24 - 48;
/**
 * Luft zwischen den Trennlinien und dem Inhalt der Mitte, links und rechts gleich: zusätzlich zum Seitenrand (24), also
 * 48 bis zur Linie (Maria, 2026-12-21: „einfach auf beiden Seiten verdoppelt“).
 */
export const DESKTOP_COLUMN_AIR = 24;
/** Mehr Luft innen an den Außenspalten: rechts in der Seitenleiste, links in der rechten Spalte (Maria, 2026-12-21) */
export const DESKTOP_SIDE_AIR = 16;
/**
 * Ab hier zeigt die Seitenleiste die Namen. Der Inhalt bekommt die Luft vor der Navigation (Daria, 2026-11-29: „Hier
 * auch wäre eher Luft um den Post wichtiger, als Luft auf das Menu“): Erst wenn Seitenleiste, 24 px, die volle
 * Lesebreite und 24 px nebeneinander passen, klappt die Leiste auf. Darunter bleibt sie eine schmale Icon-Leiste.
 */
export const DESKTOP_LABELS_FROM = DESKTOP_SIDE_WIDTH + DESKTOP_SIDE_AIR + 24 + DESKTOP_COLUMN_AIR + DESKTOP_CONTENT_WIDTH + DESKTOP_COLUMN_AIR + 24;
/** Muss zu `max-width` von `#root` in `public/index.html` passen: ab hier hat die App die volle Fensterbreite */
const isDesktopWidth = (width: number) => Platform.OS === 'web' && width >= DESKTOP_FROM;

/** `desktop`: Seitenleiste und Lesebreite. `wideNav`: rechte Spalte und breiter Feed. `labels`: Seitenleiste mit Namen. */
export function useDesktop() {
  const { width } = useWindowDimensions();
  const wide = useSyncExternalStore(subscribeWide, isWideWeb, () => false);
  const desktop = isDesktopWidth(width) && !wide;
  return {
    desktop,
    wideNav: desktop && width >= DESKTOP_WIDE_FROM,
    labels: desktop && width >= DESKTOP_LABELS_FROM,
    /** Platz für zwei Flächen nebeneinander: Chats mit Verlauf, Post mit Foto links und Text rechts */
    twoPane: desktop && width >= DESKTOP_TWO_PANE_FROM,
  };
}

/**
 * Reicht die Seite bis an den rechten Rand des Fensters? Nur dort darf eine Illustration angeschnitten sein (Daria,
 * 2026-11-29: Kater im Kopf der Visitenkarte). In den Apps immer. Im Browser endet die Seite sonst an einer Kante mitten
 * im Fenster: in der Desktop-Fassung an der Spalte, im schmalen Rahmen bei `WEB_MAX_WIDTH`, auf breiten Seiten ab
 * `WEB_WIDE_FROM` am Innenrand.
 */
export function useReachesEdge() {
  const { width } = useWindowDimensions();
  const wide = useSyncExternalStore(subscribeWide, isWideWeb, () => false);
  if (Platform.OS !== 'web') return true;
  return wide ? width < WEB_WIDE_FROM : width <= WEB_MAX_WIDTH;
}

/**
 * Wie `useWindowDimensions`, im Browser aber höchstens `WEB_MAX_WIDTH` breit (auf breiten Seiten `WEB_WIDE_MAX_WIDTH`,
 * in der Desktop-Fassung `DESKTOP_CONTENT_WIDTH`).
 */
export function useAppDimensions() {
  const window = useWindowDimensions();
  if (Platform.OS !== 'web') return window;
  const max = isWideWeb() ? WEB_WIDE_MAX_WIDTH : isDesktopWidth(window.width) ? DESKTOP_CONTENT_WIDTH : WEB_MAX_WIDTH;
  return { ...window, width: Math.min(window.width, max) };
}

/**
 * Abstandsrollen zur aktuellen Breite (`packages/ui/theme/gap.ts`, Designprinzipien 2026-11-29). Handy und Apps bekommen
 * immer die Werte der kleinsten Klasse, da die Desktop-Fassung nur im Browser greift.
 */
export function useGap(): Gaps {
  const { width } = useWindowDimensions();
  const { desktop } = useDesktop();
  return gapsFor(widthClassOf(width, desktop));
}

/**
 * Abstandsrollen für Bausteine in der Inhaltsspalte. Ein Baustein richtet sich nach seinem Platz, nicht nach dem
 * Fenster (Designprinzipien 2026-11-29): Die Spalte ist am Desktop höchstens 620 px breit (`DESKTOP_CONTENT_WIDTH`) und
 * bleibt deshalb in der Klasse „Weit“, auch in sehr breiten Fenstern. Breitere Flächen (Feed-Wand, „Meine Posts“
 * ab 1200 px) nehmen `useGap()`.
 */
export function useColumnGap(): Gaps {
  const { width } = useWindowDimensions();
  const { desktop } = useDesktop();
  return gapsFor(Math.min(widthClassOf(width, desktop), 1) as WidthClass);
}

/**
 * Seitenrand: eine linke Linie für alle Seiten (Designprinzipien 2026-11-29, Grundsatz 2). Am Handy 16, am Desktop 24.
 * Seiten nehmen ihn hier statt eigener 20 oder 24 px. Flächen, die bis an den Rand reichen, rücken um ihn hinaus.
 */
export function usePageGutter(): number {
  return useColumnGap().gutter;
}
