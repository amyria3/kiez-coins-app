import { useCallback, useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { space } from '@kiezcoins/ui/theme/tokens';
import { DESKTOP_ASIDE_WIDTH, DESKTOP_CONTENT_WIDTH, DESKTOP_MENU_WIDTH, DESKTOP_COLUMN_AIR, DESKTOP_SIDE_AIR, useDesktop } from '@kiezcoins/ui/theme/layout';
import { gapsFor } from '@kiezcoins/ui/theme/gap';

/**
 * Spalten der Desktop-Fassung: Ablagen der rechten Spalte, Breite der Mitte, Raster. Die Seiten melden hier, was sie
 * brauchen; den Rahmen zeichnet die App (`DesktopFrame` in KiezCoins). Ohne Datenbank und ohne App-Zustand, damit
 * jede App des Pakets dieselben Spalten hat.
 */

/** Abstand im Desktop-Raster: zwischen Seitenleiste, Spalten, rechter Spalte und Fensterrand */
export const GRID = space[48];
/** Seitenrand am Desktop (`usePageGutter`, Rolle `gutter` der Klasse Weit) */
export const PAGE_GUTTER_DESK = gapsFor(1).gutter;
export const COLUMN_AIR = DESKTOP_COLUMN_AIR;
export const SIDE_AIR = DESKTOP_SIDE_AIR;
/** Abstand von der Trennlinie bis zum Text der rechten Spalte */
export const ASIDE_PAD = GRID - PAGE_GUTTER_DESK + SIDE_AIR;
/** Zeile 2 des Rasters: 28 px Rand, 48 px Schalter, 48 px Abstand. Hier beginnen „Posten“, der Inhalt und die rechte Spalte. */
export const ROW_TWO = space[24] + space[4] + space[48] + GRID;

/** Rechte Spalte: Die Seite, die vorn ist, legt dort ihren Inhalt ab (DesktopAside.web.tsx) */
let asideHost: HTMLElement | null = null;
const asideListeners = new Set<() => void>();
export const subscribeAside = (l: () => void) => {
  asideListeners.add(l);
  return () => asideListeners.delete(l);
};
const readAside = () => asideHost;
export const setAsideHost = (el: unknown) => {
  const next = (el as HTMLElement | null) ?? null;
  if (next === asideHost) return;
  asideHost = next;
  asideListeners.forEach((l) => l());
};
export function useAsideHost(): HTMLElement | null {
  return useSyncExternalStore(subscribeAside, readAside, () => null);
}

/** Wie viele Seiten gerade etwas in die rechte Spalte legen: Ohne Inhalt nimmt sie keinen Platz ein */
let asideUsers = 0;
export const readAsideUsed = () => asideUsers > 0;
export function claimAside() {
  asideUsers += 1;
  asideListeners.forEach((l) => l());
  return () => {
    asideUsers -= 1;
    asideListeners.forEach((l) => l());
  };
}

/**
 * Untere Zelle der rechten Spalte (Maria, 2026-12-21: „rechte Spalte horizontal geteilt. Wenn die Zelle unten rechts leer
 * ist, verschwindet sie komplett, ansonsten wächst sie max auf die Hälfte der Höhe. Klicke ich darauf, wächst sie auf
 * 80% der Höhe. Dasselbe Wachstum-Verhalten gilt für die Zelle oben rechts.“). Dort stehen schwebende Konversationen
 * (`FloatingConversation` über `DesktopDock`), statt über dem Inhalt der Spalte zu liegen.
 */
let dockHost: HTMLElement | null = null;
let dockUsers = 0;
/** Gibt es die Spalte gerade (angemeldet, ab 1200 px)? Sonst bleibt die Konversation in der Inhaltsspalte. */
let dockReady = false;
const dockListeners = new Set<() => void>();
export const subscribeDock = (l: () => void) => {
  dockListeners.add(l);
  return () => dockListeners.delete(l);
};
const notifyDock = () => dockListeners.forEach((l) => l());
export const setDockHost = (el: unknown) => {
  const next = (el as HTMLElement | null) ?? null;
  if (next === dockHost) return;
  dockHost = next;
  notifyDock();
};
export const useDockHost = () => useSyncExternalStore(subscribeDock, () => dockHost, () => null);
export const useDockReady = () => useSyncExternalStore(subscribeDock, () => dockReady, () => false);
export const readDockUsed = () => dockUsers > 0;
export function claimDock() {
  dockUsers += 1;
  notifyDock();
  return () => {
    dockUsers -= 1;
    notifyDock();
  };
}
export function setDockReady(next: boolean) {
  if (next === dockReady) return;
  dockReady = next;
  notifyDock();
}

/**
 * Ablage der Pille mit den Einstellungen der Seite (Maria, 2026-12-21: „Als Ausgangsposition gern über ‚Etwas posten‘
 * und leicht nach links versetzt, so dass man merkt, dass es beweglich ist und da einfach ‚abgelegt‘ wurde“). Die
 * Seitenleiste meldet, wo ihre Hauptaktion steht; die Pille liegt in einer Ebene über dem ganzen Fenster, damit man sie
 * überallhin ziehen kann, ohne dass die Leiste sie abschneidet.
 */
let pillHost: HTMLElement | null = null;
let pillAnchor: { left: number; top: number; width: number } | null = null;
const pillListeners = new Set<() => void>();
const subscribePill = (l: () => void) => {
  pillListeners.add(l);
  return () => pillListeners.delete(l);
};
const notifyPill = () => pillListeners.forEach((l) => l());
export const setPillHost = (el: unknown) => {
  const next = (el as HTMLElement | null) ?? null;
  if (next === pillHost) return;
  pillHost = next;
  notifyPill();
};
export const usePillHost = () => useSyncExternalStore(subscribePill, () => pillHost, () => null);
/** Linke obere Ecke und Breite der Hauptaktion unten in der Seitenleiste, gemessen an der Ebene der Pille */
export const usePillAnchor = () => useSyncExternalStore(subscribePill, () => pillAnchor, () => null);
export function setPillAnchor(next: { left: number; top: number; width: number } | null) {
  if (next === pillAnchor || (next && pillAnchor && next.left === pillAnchor.left && next.top === pillAnchor.top && next.width === pillAnchor.width)) return;
  pillAnchor = next;
  notifyPill();
}

/** Höhe der Zellen: ohne Wahl unten höchstens die Hälfte, angeklickt die angeklickte 80 %, die andere den Rest */
export const DOCK_MAX = { none: '50%', bottom: '80%', top: '20%' } as const;
/** Schmaler als das trennt der Text der Konversation fast jede Zeile (Maria, 2026-12-21: „Umbruch“) */
export const DOCK_MIN_WIDTH = 330;

/**
 * Lage der Inhaltsspalte im Fenster (links, Breite), am Desktop gemessen. Schwebende Konversationen stehen darin, statt
 * über Seitenleiste oder rechte Spalte zu laufen (Maria, 2026-12-20: „brauchen dafür einen besseren Platz“).
 */
type ColumnFrame = { left: number; width: number };
let columnFrame: ColumnFrame | null = null;
const frameListeners = new Set<() => void>();
const subscribeFrame = (l: () => void) => {
  frameListeners.add(l);
  return () => frameListeners.delete(l);
};
export function setColumnFrame(left: number, width: number) {
  if (columnFrame && columnFrame.left === left && columnFrame.width === width) return;
  columnFrame = { left, width };
  frameListeners.forEach((l) => l());
}
export const useColumnFrame = () => useSyncExternalStore(subscribeFrame, () => columnFrame, () => null);


/**
 * Breite des Inhalts der Seite, die vorn ist. Ohne Angabe die Lesebreite `DESKTOP_CONTENT_WIDTH`; der Feed nimmt mehr,
 * damit zwei Spalten Posts nebeneinander passen.
 */
let contentWidth: number = DESKTOP_CONTENT_WIDTH;
const widthListeners = new Set<() => void>();
export const subscribeWidth = (l: () => void) => {
  widthListeners.add(l);
  return () => widthListeners.delete(l);
};
const setContentWidth = (w: number) => {
  if (w === contentWidth) return;
  contentWidth = w;
  widthListeners.forEach((l) => l());
};
export function useDesktopContentWidth(width: number | undefined) {
  useFocusEffect(
    useCallback(() => {
      if (!width) return;
      setContentWidth(width);
      return () => setContentWidth(DESKTOP_CONTENT_WIDTH);
    }, [width]),
  );
}

/**
 * Einstellungsseiten außerhalb von „Dein Konto“ (Gruppe, Schaufenster verwalten und bearbeiten, Visitenkarte
 * bearbeiten) stehen so breit wie die Menü- und Kontoseiten (Maria Arkadieff, 2026-12-21: „Alle auf 420“). Sie sind
 * gleich gebaut (SettingsSections), also gleich breit. `on` für Seiten, die nur zeitweise Einstellungsseite sind.
 */
export function useSettingsWidth(on = true) {
  useDesktopContentWidth(on ? DESKTOP_MENU_WIDTH : undefined);
}

/**
 * Zusätzliche Breite der rechten Spalte, die die Mitte abgibt (Daria, 2026-11-30: „Die Spalte mit dem Tag kann locker
 * 40% schmaler werden“): Solange „Neue Erinnerung“ neben dem Tag steht, wird die Mitte schmaler und die Spalte um
 * genau so viel breiter. Das Ganze bleibt gleich breit und steht still (`stageMax` rechnet ohne), nur die Grenze
 * dazwischen gleitet: Die Mitte füllt mit `flex: 1`, was neben der Spalte bleibt.
 */
let asideExtra = 0;
const extraListeners = new Set<() => void>();
export const subscribeExtra = (l: () => void) => {
  extraListeners.add(l);
  return () => extraListeners.delete(l);
};
export function setAsideExtra(px: number) {
  if (px === asideExtra) return;
  asideExtra = px;
  extraListeners.forEach((l) => l());
}

/**
 * Rechte Spalte so breit wie ihr Inhalt (Daria, 2026-11-30: „den ganzen Stapel mittig setzen“, als Layout-Prinzip):
 * Eine kurze Liste wie „Auf dieser Seite“ ließ in der festen Spalte rechts rund 120 px leer, das Ganze kippte nach
 * links. Meldet der Inhalt seine Breite, wird die Spalte genau so breit, und Leiste, Inhalt und Spalte stehen als
 * Block mittig. 0 heißt feste Breite (z. B. „Neue Erinnerung“).
 */
let asideFit = 0;
const fitListeners = new Set<() => void>();
export const subscribeFit = (l: () => void) => {
  fitListeners.add(l);
  return () => fitListeners.delete(l);
};
export function setAsideFit(px: number) {
  const next = Math.min(Math.ceil(px), DESKTOP_ASIDE_WIDTH);
  if (next === asideFit) return;
  asideFit = next;
  fitListeners.forEach((l) => l());
}

/**
 * Innere Luft wächst mit dem Fenster (Daria, 2026-12-01: „Kann dieser padding mit der Erhöhung von vw ein bisschen
 * dynamisch wachsen? Nicht so stark im Verhältnis zum padding außen … in einer mathematischen Kurve, die garantiert
 * dass es ausgehend vom breiten-Minimum wenig wächst. Dann aber immer stärker“): Zu den 48 px zwischen Leiste, Mitte
 * und rechter Spalte kommt `INNER_GROW · t²` dazu, mit t von 0 bei 1200 px (ab da gibt es alle drei Spalten) bis 1 bei
 * 1920 px. Die Parabel steigt am Anfang kaum (1280: +1, 1440: +7, 1512: +12) und dann immer steiler (1728: +34,
 * 1920: +64). Darüber bleibt es bei 112. Die Luft außen wächst schneller: Sie bekommt alles, was übrig bleibt.
 */
const INNER_GROW = space[32] + space[32];
const INNER_FROM = 1200;
const INNER_TO = 1920;
/** Luft der Mitte zu den Trennlinien wie in `DesktopNav` (`columnAir`): 24 plus das Mitwachsen breiter Fenster */
export function useColumnAir(): number {
  const { labels } = useDesktop();
  const { width } = useWindowDimensions();
  return COLUMN_AIR + (labels ? innerGrow(width) : 0);
}

export function innerGrow(windowWidth: number) {
  const t = Math.min(1, Math.max(0, (windowWidth - INNER_FROM) / (INNER_TO - INNER_FROM)));
  return Math.round(INNER_GROW * t * t);
}

/** Für den Rahmen der App (`DesktopFrame`): aktuelle Werte der Ablagen */
export const readAsideHost = () => asideHost;
export const readDockHost = () => dockHost;
export const readPillHost = () => pillHost;
export const readContentWidth = () => contentWidth;
export const readAsideExtra = () => asideExtra;
export const readAsideFit = () => asideFit;
