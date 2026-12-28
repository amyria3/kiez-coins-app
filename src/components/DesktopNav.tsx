import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { themed, color, font, markerShape, radius, sideNav, size, space, stroke, text, withAlpha, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { appLook } from '@kiezcoins/ui/theme/look';
import { handShapePath } from './handShape';
import { FancyFill } from './FancyFill';
import { DESKTOP_ASIDE_WIDTH, DESKTOP_CONTENT_WIDTH, DESKTOP_FRAME_MAX, DESKTOP_MENU_WIDTH, DESKTOP_COLUMN_AIR, DESKTOP_SIDE_AIR, useDesktop } from '@kiezcoins/ui/theme/layout';
import { gapsFor } from '@kiezcoins/ui/theme/gap';
import { t } from '../data/texts';
import { useStore } from '../data/store';
import { useFriendRequests, useUnreadLive, useUnreadMessages } from '../data/chat';
import { useRoutineEnabled } from '../data/routine';
import { countButton } from '../data/remote';
import { useModes } from '../data/features';
import { cardShowcaseOf, currentOwnShowcaseOf, useMyShowcases, useShowcaseOffered, type Showcase } from '../data/showcase';
import { Icon, LINE_SCALE, type IconName } from './icons/Icon';
import { CrownIcon } from './icons/Brand';
import { WORDMARK_BOTTOM, WORDMARK_LEFT, WORDMARK_LETTERS, WORDMARK_RIGHT, WORDMARK_TOP } from './icons/wordmarkLetters';
import { Text } from './T';
import { UnreadBadge, UnreadCount } from './UnreadBadge';
import { KaterCircle } from './Content';
import type { TabKey } from './TabBar';
import { feedHref, groupFeedHref } from '../lib/feedLink';
import { hoverTone } from './HoverFill';
import { usePillDockHeight } from './FloatingPill';

/**
 * Desktop-Fassung, Schritt 1 (Daria, 2026-11-28, Variante B aus dem Entwurf „KiezCoins am Desktop“): Ab 680 px
 * Fensterbreite steht links eine Seitenleiste statt der Tab-Leiste unten, der Inhalt hat 620 px Lesebreite in der
 * Mitte. Ab 880 px zeigt die Leiste die Namen neben den Icons, darunter nur die Icons. Ab 1200 px gibt es rechts eine
 * weitere Spalte, in die die Seite vorn etwas legen kann (DesktopAside).
 *
 * Eine Formensprache für beide Breiten, wie in der Tab-Leiste (Daria, 2026-11-28: „inkonsistent“): Jeder Eintrag ist
 * eine Pille, schmal ein Kreis. Der gewählte Eintrag trägt die Tönung seiner Farbe, „Posten“ ist voll gefüllt.
 *
 * Die Seiten bleiben, wie sie sind: Jede Seite mit Tab-Leiste meldet hier, welcher Tab aktiv ist und was ihre Knöpfe
 * tun (`useDesktopNavState` in TabBar). Die Seitenleiste zeigt den Stand der Seite, die gerade vorn ist.
 */

/** Was die vordere Seite der Leiste mitgibt, wie die Props der Tab-Leiste */
export type DesktopNavState = {
  active: TabKey;
  routineActive: boolean;
  onFeedPress: () => void;
  onMenuPress: () => void;
  onCreatePress?: () => void;
  onRoutinePress?: () => void;
};

let current: DesktopNavState | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const read = () => current;

/** Tab-Leiste in der Desktop-Fassung: zeigt nichts, meldet aber ihren Stand an die Seitenleiste, solange ihre Seite vorn ist */
export function useDesktopNavState(state: DesktopNavState, enabled: boolean) {
  const { active, routineActive, onFeedPress, onMenuPress, onCreatePress, onRoutinePress } = state;
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      const mine = { active, routineActive, onFeedPress, onMenuPress, onCreatePress, onRoutinePress };
      current = mine;
      listeners.forEach((l) => l());
      // Verliert die Seite den Fokus, gilt ihr Stand nicht mehr (Daria, 2026-11-30: „Klick bringt mich nicht hin“): Lag
      // eine Seite ohne Tab-Leiste vorn, etwa Gruppen oder Schaufenster, rief „Routine“ noch den Knopf des Feeds
      // darunter auf und schaltete dort unsichtbar um. Ohne Stand nimmt die Leiste den Weg über die Adresse.
      return () => {
        if (current !== mine) return;
        current = null;
        listeners.forEach((l) => l());
      };
    }, [enabled, active, routineActive, onFeedPress, onMenuPress, onCreatePress, onRoutinePress]),
  );
}

/** Rechte Spalte: Die Seite, die vorn ist, legt dort ihren Inhalt ab (DesktopAside.web.tsx) */
let asideHost: HTMLElement | null = null;
const asideListeners = new Set<() => void>();
const subscribeAside = (l: () => void) => {
  asideListeners.add(l);
  return () => asideListeners.delete(l);
};
const readAside = () => asideHost;
const setAsideHost = (el: unknown) => {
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
const readAsideUsed = () => asideUsers > 0;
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
const subscribeDock = (l: () => void) => {
  dockListeners.add(l);
  return () => dockListeners.delete(l);
};
const notifyDock = () => dockListeners.forEach((l) => l());
const setDockHost = (el: unknown) => {
  const next = (el as HTMLElement | null) ?? null;
  if (next === dockHost) return;
  dockHost = next;
  notifyDock();
};
export const useDockHost = () => useSyncExternalStore(subscribeDock, () => dockHost, () => null);
export const useDockReady = () => useSyncExternalStore(subscribeDock, () => dockReady, () => false);
const readDockUsed = () => dockUsers > 0;
export function claimDock() {
  dockUsers += 1;
  notifyDock();
  return () => {
    dockUsers -= 1;
    notifyDock();
  };
}
function setDockReady(next: boolean) {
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
const setPillHost = (el: unknown) => {
  const next = (el as HTMLElement | null) ?? null;
  if (next === pillHost) return;
  pillHost = next;
  notifyPill();
};
export const usePillHost = () => useSyncExternalStore(subscribePill, () => pillHost, () => null);
/** Linke obere Ecke und Breite der Hauptaktion unten in der Seitenleiste, gemessen an der Ebene der Pille */
export const usePillAnchor = () => useSyncExternalStore(subscribePill, () => pillAnchor, () => null);
function setPillAnchor(next: { left: number; top: number; width: number } | null) {
  if (next === pillAnchor || (next && pillAnchor && next.left === pillAnchor.left && next.top === pillAnchor.top && next.width === pillAnchor.width)) return;
  pillAnchor = next;
  notifyPill();
}

/** Höhe der Zellen: ohne Wahl unten höchstens die Hälfte, angeklickt die angeklickte 80 %, die andere den Rest */
const DOCK_MAX = { none: '50%', bottom: '80%', top: '20%' } as const;
/** Schmaler als das trennt der Text der Konversation fast jede Zeile (Maria, 2026-12-21: „Umbruch“) */
const DOCK_MIN_WIDTH = 330;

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
function setColumnFrame(left: number, width: number) {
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
const subscribeWidth = (l: () => void) => {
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
const subscribeExtra = (l: () => void) => {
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
const subscribeFit = (l: () => void) => {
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

/** Höchstens so weit darf eine Rollfläche vor der rechten Kante der Spalte enden, damit ihr Balken an den Fensterrand rückt */
const EDGE_SLACK = 16;

/** Rahmen der App: auf dem Desktop Seitenleiste links und Inhalt in Lesebreite, sonst nur der Inhalt */
export function DesktopFrame({ children }: { children: ReactNode }) {
  const { desktop, wideNav, labels } = useDesktop();
  const { currentUserId } = useStore();
  const pathname = usePathname();
  const pageWidth = useSyncExternalStore(subscribeWidth, () => contentWidth, () => DESKTOP_CONTENT_WIDTH);
  // Seiten mit zentriertem Inhalt ohne eigene Breite: schmalere Mitte, mehr Luft außen (`DESKTOP_MENU_WIDTH`)
  const width = pageWidth === DESKTOP_CONTENT_WIDTH && under(pathname, MENU_PATHS) ? DESKTOP_MENU_WIDTH : pageWidth;
  const asideUsed = useSyncExternalStore(subscribeAside, readAsideUsed, () => false);
  const extra = useSyncExternalStore(subscribeExtra, () => asideExtra, () => 0);
  const fit = useSyncExternalStore(subscribeFit, () => asideFit, () => 0);
  const dockUsed = useSyncExternalStore(subscribeDock, readDockUsed, () => false);
  // Platz unten für die angedockte Pille, damit der Inhalt über ihr endet statt unter ihr
  const pillDock = usePillDockHeight();
  const { width: windowWidth } = useWindowDimensions();
  const nav = desktop && !!currentUserId && !pathname.startsWith('/onboarding');
  useEffect(() => setDockReady(nav && wideNav), [nav, wideNav]);
  // Welche Zelle der rechten Spalte zuletzt angeklickt wurde. Nur solange es beide gibt.
  const [grown, setGrown] = useState<'top' | 'bottom' | null>(null);
  const both = asideUsed && dockUsed;
  useEffect(() => {
    if (!both) setGrown(null);
  }, [both]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !both) return;
    // Am DOM, nicht über React: Der Inhalt kommt per Portal aus der Seite, seine Klicks laufen in React nicht hier durch
    const top = asideHost;
    const bottom = dockHost;
    if (!top || !bottom) return;
    const onTop = () => setGrown('top');
    const onBottom = () => setGrown('bottom');
    top.addEventListener('pointerdown', onTop);
    bottom.addEventListener('pointerdown', onBottom);
    return () => {
      top.removeEventListener('pointerdown', onTop);
      bottom.removeEventListener('pointerdown', onBottom);
    };
  }, [both]);
  // Rollbalken in der Farbe des Looks statt im Grau des Browsers (Daria, 2026-11-28: „Wieder ein Grauton“).
  // `scrollbar-color` vererbt sich, deshalb reicht die Angabe an <html>.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !desktop) return;
    const root = document.documentElement.style;
    root.setProperty('scrollbar-color', `${withAlpha(color.accent.primary, 0.45)} transparent`);
    return () => {
      root.removeProperty('scrollbar-color');
    };
  }, [desktop]);
  // Rollbalken am Fensterrand (Daria, 2026-11-30: „rechts zur Scrolleiste viel weniger platz als links“): Jede Seite
  // rollt in ihrer eigenen Fläche, der Balken saß deshalb im rechten Rand der Spalte, 24 px neben dem Inhalt, während
  // links Leiste und Fensterrand Luft gaben. Rollflächen, die an der rechten Kante der Spalte enden, reichen jetzt bis
  // zum Fensterrand und rücken ihren Inhalt um dieselbe Strecke zurück: Der Balken steht am Fensterrand, der Inhalt
  // bleibt, wo er ist, und die Luft bis zum Balken ist so groß wie links.
  const columnRef = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !desktop) return;
    const col = columnRef.current as unknown as HTMLElement | null;
    if (!col || typeof col.getBoundingClientRect !== 'function') return;
    let frame = 0;
    const apply = () => {
      frame = 0;
      const colRect = col.getBoundingClientRect();
      const colPad = parseFloat(getComputedStyle(col).paddingLeft) || 0;
      setColumnFrame(colRect.left + colPad, colRect.width - colPad - (parseFloat(getComputedStyle(col).paddingRight) || 0));
      // Auch mit rechter Spalte (Daria, 2026-11-30: „Immer noch links mehr space als rechts zur Scrollleiste“): Die
      // Rollfläche reicht unter der rechten Spalte hindurch bis zum Fensterrand, die Spalte liegt darüber.
      const reach = Math.max(0, Math.round(document.documentElement.clientWidth - colRect.right));
      col.querySelectorAll<HTMLElement>('div').forEach((el) => {
        const marked = el.dataset.kcEdge === '1';
        if (!marked) {
          // Auch Rollflächen, die ein paar Pixel vor der Kante enden, weil die Seite einen eigenen Rand mitbringt (Routine:
          // 8 px; Daria, 2026-11-30: „Again Layout“). Die Lücke kommt zur Strecke bis zum Fensterrand hinzu.
          const gap = Math.round(colRect.right - el.getBoundingClientRect().right);
          if (gap < -2 || gap > EDGE_SLACK) return;
          const cs = getComputedStyle(el);
          if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll') return;
          el.dataset.kcEdge = '1';
          el.dataset.kcPad = String(parseFloat(cs.paddingRight) || 0);
          el.dataset.kcGap = String(Math.max(0, gap));
        }
        const pad = Number(el.dataset.kcPad) || 0;
        const far = reach + (Number(el.dataset.kcGap) || 0);
        el.style.marginRight = far ? `${-far}px` : '';
        el.style.paddingRight = far ? `${pad + far}px` : '';
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    schedule();
    const watch = new MutationObserver(schedule);
    watch.observe(col, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    // Das Raster gleitet beim Seitenwechsel auf die neue Breite, die Spalte meldet jede Änderung ihrer Größe
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    size?.observe(col);
    return () => {
      watch.disconnect();
      size?.disconnect();
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [desktop]);
  if (!desktop) return <>{children}</>;
  // Ohne Konto (Anmeldung, Einstieg) gibt es nichts zu navigieren: nur die Lesebreite (`nav` oben)
  /**
   * Das Raster zieht sich zusammen (Daria, 2026-11-29: „Wenn wir Space nicht brauchen, muss sich die mittlere Leiste
   * entsprechend zusammenziehen (am Besten animiert / flüssig) - alle Inhalte bleiben aber zentriert“): Die mittlere
   * Spalte ist so breit, wie die Seite sie braucht (`useDesktopContentWidth`), nie breiter. Das Ganze aus Seitenleiste,
   * Inhalt und rechter Spalte steht mittig im Fenster und gleitet beim Wechsel der Seite auf die neue Breite.
   */
  // Gespiegelte Luft (Daria, 2026-11-29: „es orientiert sich nicht mehr am jeweiligen Content symmetrisch, wobei sich
  // luft ganz lins und luft ganz rechts spiegeln“): Vom linken Fensterrand bis zum ersten Inhalt ist es so weit wie vom
  // letzten Inhalt bis zum rechten Fensterrand, bei jeder Breite. Das Ganze steht mittig, `air` ist der Abstand innen.
  // Mit Namen 48, als schmale Icon-Leiste 24 (Einträge 48 breit, mittig in 96).
  const air = labels ? GRID : (SIDE_RAIL - ITEM) / 2;
  // Leiste so breit wie ihr breitester Eintrag (Daria, 2026-11-30: „Links massig Platz … durch den insgesamt
  // vorhandenen Platz in der linken Leiste kippt alles nach rechts“): Mit fester Breite von 336 px endeten die Einträge
  // gut 100 px vor der Trennlinie, vom Menü bis zum Inhalt lag fast dreimal so viel Luft wie vom Inhalt bis zur rechten
  // Spalte. Jetzt liegen zwischen Eintrag und Inhalt wie zwischen Inhalt und rechter Spalte 48 px (24 bis zur Linie,
  // 24 Seitenrand). Leiste und Bühne stehen zusammen mittig, die Luft zum Fensterrand bleibt links und rechts gleich.
  const tail = air - PAGE_GUTTER_DESK;
  const asideOn = wideNav && (asideUsed || dockUsed);
  const asideW = dockUsed ? Math.max(fit || DESKTOP_ASIDE_WIDTH, DOCK_MIN_WIDTH) : fit || DESKTOP_ASIDE_WIDTH;
  const grow = labels ? innerGrow(windowWidth) : 0;
  // Die Mitte wächst innen mit wie Seitenleiste und rechte Spalte (Maria Arkadieff, 2026-12-21, Routine bei 1920 px: „Da
  // könnte immer noch mehr Platz rechts und links“): Luft zu beiden Linien 48 + `grow`, der Inhalt bleibt so breit.
  const columnAir = COLUMN_AIR + grow;
  const stageMax = width + 2 * columnAir + (asideOn ? asideW + GRID + ASIDE_PAD + grow : tail);
  return (
    <View style={styles.window}>
    <View style={[styles.frame, nav && styles.frameGrid, nav && grow ? { maxWidth: DESKTOP_FRAME_MAX + 4 * grow } : null, nav && labels && !asideOn && styles.frameNoAside]}>
      {nav ? <Sidebar wide={labels} grow={grow} /> : null}
      {/* Ab 1200 px ein festes Raster (Designprinzipien 2026-11-29): Seitenleiste, Inhalt und rechte Spalte liegen je
          48 px auseinander. Hat die Seite rechts etwas, füllt der Inhalt den Platz bis dorthin, damit zwischen Inhalt
          und rechter Spalte kein leerer Streifen bleibt (Daria, 2026-11-29). Breiter als `DESKTOP_FRAME_MAX` wächst
          nur der Rand links und rechts vom Ganzen. */}
      <View style={[styles.stage, nav && styles.stageGrid, nav && { maxWidth: stageMax }]}>
        <View ref={columnRef} style={[styles.column, nav && styles.columnNav, nav && grow ? { paddingLeft: columnAir, paddingRight: columnAir } : null, { maxWidth: width + (nav ? 2 * columnAir : 0) }]}>{children}</View>
        {/* Rechte Spalte ab 1200 px. Sie nimmt nur Platz ein, wenn die Seite vorn etwas hineinlegt. */}
        {/* Ohne rechte Spalte derselbe Rand rechts wie links: 48 px bis zum Rand (Daria, 2026-11-29: „Wieder kein Space zur Scrolleiste“) */}
        {/* Zwei Zellen übereinander: oben der Inhalt der Seite, unten Konversationen (`DesktopDock`). Die untere gibt es
            nur, wenn dort etwas steht. */}
        {nav && wideNav ? (
          <View style={asideOn ? [styles.aside, { width: asideW + extra + ASIDE_PAD + grow }] : { width: tail }}>
            {/* Außen steht die Zelle still, innen rollt der Inhalt: Die angedockte Pille (`FloatingPill`, absolut) misst
                sich an der äußeren Fläche und bleibt unten in der Zelle, statt mitzurollen */}
            <View style={styles.asideTopEmpty}>
              <View ref={setAsideHost} style={asideUsed ? [styles.asideTop, { paddingLeft: ASIDE_PAD + grow, paddingBottom: pillDock }] : null} />
            </View>
            <View
              ref={setDockHost}
              style={dockUsed ? [styles.dock, asideUsed ? styles.dockSplit : null, { paddingLeft: ASIDE_PAD + grow, maxHeight: asideUsed ? DOCK_MAX[grown ?? 'none'] : '100%' }] : styles.dockOff}
            />
          </View>
        ) : nav ? <View style={{ width: tail }} /> : null}
      </View>
    </View>
      {nav && wideNav ? <View ref={setPillHost} pointerEvents="box-none" style={styles.pillLayer} /> : null}
    </View>
  );
}

/** Bereich der Seitenleiste zu einer Adresse: Menü für Konto und Einstellungen, sonst Chats, „Was Du so machst“ oder Feed */
const MENU_PATHS = ['/account', '/legal', '/friends', '/manage', '/texts', '/moderation'];
const ME_PATHS = ['/me', '/badge', '/badges'];
const under = (pathname: string, roots: string[]) => roots.some((r) => pathname === r || pathname.startsWith(`${r}/`));
function areaOf(pathname: string): TabKey {
  // Die Kater-Seite gehört zu den Chats, dort steht sein Gespräch (Maria Arkadieff, 2026-12-23)
  if (under(pathname, ['/chat', '/cat'])) return 'chat';
  if (under(pathname, ME_PATHS)) return 'reise';
  if (under(pathname, MENU_PATHS)) return 'menu';
  return 'feed';
}

/**
 * Einträge, die es nur in der Seitenleiste gibt (Daria, 2026-11-29: „Deine Gruppen, Dein Schaufenster und Deine
 * Visitenkarte hätte ich gern auch hier“). Ihre Seiten haben keine Tab-Leiste und melden keinen Stand, deshalb sagt die
 * Adresse, welcher davon vorn ist. Ein einzelnes fremdes Schaufenster öffnet man aus dem Feed, es bleibt beim Feed.
 * Das eigene Schaufenster in der App, seine Verwaltung (`/schaufenster`) und ihre Unterseiten gehören zu „Schaufenster“.
 */
type SideArea = 'groups' | 'showcase' | 'card';
const SHOWCASE_PAGE = /^\/schaufenster\/([^/]+)(?:\/(bearbeiten|einstellungen|druck|visitenkarte|meine-karte|post|termin))?$/;
function sideAreaOf(pathname: string, ownIds: string[], cardIds: string[]): SideArea | null {
  if (under(pathname, ['/groups'])) return 'groups';
  // Eigene Karte und Karte über ihren Schlüssel (Daria, 02.12.2026, Migration 20261202000300)
  if (pathname === '/visitenkarten' || pathname.startsWith('/visitenkarten/') || pathname.startsWith('/k/')) return 'card';
  if (pathname === '/schaufenster' || pathname === '/schaufenster/beitreten' || pathname === '/schaufenster/alle') return 'showcase';
  const page = SHOWCASE_PAGE.exec(pathname);
  if (!page || !ownIds.includes(page[1])) return null;
  if (page[2] === 'meine-karte') return 'card';
  if (page[2] === 'visitenkarte') return cardIds.includes(page[1]) ? 'card' : 'showcase';
  return 'showcase';
}

type SideFocus = { area: SideArea; name: string | null; id?: string };
/**
 * In der Liste (`name` null) oder bei einem offenen Eintrag (sein Name). Ein offener Eintrag zählt nur, wenn es mehrere
 * gibt: Mit einem einzigen gäbe es kein „Andere …“.
 */
function sideFocusOf(pathname: string, showcases: Showcase[], groups: { id: string; name: string }[]): SideFocus | null {
  if (pathname === '/groups') return { area: 'groups', name: null };
  if (pathname === '/schaufenster/alle') return { area: 'showcase', name: null };
  if (pathname === '/visitenkarten') return { area: 'card', name: null };
  const group = /^\/groups\/([^/]+)/.exec(pathname)?.[1];
  if (group && groups.length > 1) {
    const g = groups.find((x) => x.id === group);
    return g ? { area: 'groups', name: g.name, id: g.id } : null;
  }
  if (showcases.length < 2) return null;
  if (pathname === '/schaufenster') {
    const s = currentOwnShowcaseOf(showcases);
    return s ? { area: 'showcase', name: s.name } : null;
  }
  const page = SHOWCASE_PAGE.exec(pathname);
  const s = page ? showcases.find((x) => x.id === page[1] || x.slug === page[1]) : undefined;
  if (!page || !s) return null;
  return { area: page[2] === 'visitenkarte' || page[2] === 'meine-karte' ? 'card' : 'showcase', name: s.name };
}

/**
 * Eintrag eines Bereichs mit Liste (Gruppen, Schaufenster, Visitenkarten): immer „Deine …“ wie der Titel der Liste
 * (Daria, 02.12.2026: „Deine Gruppen“, ein Name an jeder Stelle), bei einem offenen Eintrag „‹ Deine anderen …“ wie die
 * Pille im Feed der Gruppe (Fläche wie Hover) und darunter markiert dessen Name.
 */
function SideEntry({
  open,
  wide,
  icon,
  label,
  otherLabel,
  selected,
  atList,
  name,
  onPress,
}: {
  wide: boolean;
  icon: IconName;
  label: string;
  otherLabel: string;
  selected: boolean;
  atList: boolean;
  name: string | null;
  onPress: () => void;
  /** Wohin der gewählte Name führt, mit dem Icon des Ziels (Gruppe: ihr Feed). Ohne: der Name ist nur Markierung */
  open?: { icon: IconName; onPress: () => void };
}) {
  if (wide && name) {
    return (
      <>
        <NavItem wide={wide} back lit label={otherLabel} role={color.nav.menu} selected={false} onPress={onPress} />
        {/* Der Name führt dorthin, wo sein Icon hinzeigt (Daria, 02.12.2026: „That should bring me to the feed daher bitte
            das entsprechende Icon“) */}
        <NavItem wide={wide} indent tone={icon} icon={open?.icon} label={name} role={color.nav.menu} selected onPress={open?.onPress ?? (() => undefined)} />
      </>
    );
  }
  return <NavItem wide={wide} icon={icon} label={label} role={color.nav.menu} selected={selected} onPress={onPress} />;
}

function Sidebar({ wide, grow = 0 }: { wide: boolean; grow?: number }) {
  const router = useRouter();
  const state = useSyncExternalStore(subscribe, read, read);
  const routineOn = useRoutineEnabled();
  // Wo die Hauptaktion steht: Darüber legt die Seite ihre Pille ab (`DesktopPill`)
  const anchorRef = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof ResizeObserver === 'undefined') return;
    const el = anchorRef.current as unknown as HTMLElement | null;
    if (!el || typeof el.getBoundingClientRect !== 'function') return;
    const measure = () => {
      const target = (el.firstElementChild as HTMLElement | null) ?? el;
      const r = target.getBoundingClientRect();
      const base = pillHost?.getBoundingClientRect();
      setPillAnchor(r.height ? { left: Math.round(r.left - (base?.left ?? 0)), top: Math.round(r.top - (base?.top ?? 0)), width: Math.round(r.width) } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    // Das Raster gleitet beim Seitenwechsel mittig auf die neue Breite (`stageGrid`, `transition`): Die Leiste wandert
    // dabei mit, ohne ihre Größe zu ändern. Nach jedem Gleiten neu messen.
    document.addEventListener('transitionend', measure, true);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      document.removeEventListener('transitionend', measure, true);
      setPillAnchor(null);
    };
  }, []);
  const { currentUserId: me, mode } = useStore();
  useUnreadLive(me, mode === 'live');
  const unread = useUnreadMessages();
  const requests = useFriendRequests();
  // Ohne Meldung einer Seite, z. B. nach direktem Laden einer Unterseite, sagt die Adresse, welcher Bereich vorn ist.
  // Vorher war dann immer „Feed“ markiert.
  const pathname = usePathname();
  const groupsOn = useModes().isVisible('groups');
  // Ohne „Nein“ zum eigenen Schaufenster in der Einführung (Daria, 01.12.2026)
  const showcaseOn = useShowcaseOffered();
  // Nach dem Bearbeiten eines Schaufensters neu fragen, ob es die Digitale Visitenkarte gibt
  const showcases = useMyShowcases(under(pathname, ['/schaufenster']) ? pathname : '');
  const card = cardShowcaseOf(showcases);
  // Die Adresse trägt den Kurznamen, alte Links noch die Id (Daria, 01.12.2026)
  const side = sideAreaOf(pathname, showcases?.flatMap((s) => [s.id, s.slug]) ?? [], card ? [card.id, card.slug] : []);
  const active = side ?? state?.active ?? areaOf(pathname);
  const routineActive = !side && (state?.routineActive ?? pathname.startsWith('/routine'));
  const feedOn = active === 'feed' && !routineActive;

  const toRoutine = () => {
    if (routineActive) return;
    if (state?.onRoutinePress) state.onRoutinePress();
    else router.dismissTo(feedHref({ reiter: 'routine' }));
  };
  const toFeed = () => (state ? state.onFeedPress() : router.dismissTo(feedHref()));
  const toChat = () => {
    if (active === 'chat') return;
    if (active === 'menu') router.dismissTo('/chat');
    else router.push('/chat');
  };
  const toMenu = () => (active === 'menu' ? undefined : state ? state.onMenuPress() : router.push('/account'));
  const toMe = () => (active === 'reise' ? undefined : router.push('/me'));
  const toGroups = () => (pathname === '/groups' ? undefined : router.push('/groups'));
  // „Schaufenster“ und „Digitale Visitenkarten“ führen zur Liste wie „Gruppen“ (Daria, 02.12.2026: „dasselbe UI Pattern
  // für Ansicht und Verwaltung … wie Gruppen“). Den Schnellzugriff unten mit einer vorausgewählten Karte gibt es weiter.
  const toShowcase = () => (pathname === '/schaufenster/alle' ? undefined : router.push('/schaufenster/alle'));
  // Wo Du im Bereich bist (Daria, 02.12.2026: „Das ist ein Pattern, das ich auf Desktop regelmäßig nutzen will“): In der
  // Liste heißt der Eintrag „Deine …“. Ist ein Eintrag offen und gibt es mehrere, steht „‹ Andere …“ und darunter
  // markiert sein Name ohne Icon.
  const { groups } = useStore();
  const focus = sideFocusOf(pathname, showcases ?? [], groups);
  const focusGroup = focus?.area === 'groups' && focus.id ? groups.find((g) => g.id === focus.id) : undefined;
  // Mit eigenem Schaufenster heißt der Eintrag immer nach der Zahl (Daria, 02.12.2026: „Deine Schaufenster, wenn ich
  // mehr als 1 hab und ‚Dein Schaufenster‘ wenn ich 1 hab“), ohne eines bleibt „Schaufenster“.
  const ownShowcases = showcases?.length ?? 0;
  const showcaseLabel = t(ownShowcases > 1 ? 'Deine Schaufenster' : ownShowcases === 1 ? 'Dein Schaufenster' : 'Schaufenster');
  const toCard = () => (pathname === '/visitenkarten' ? undefined : router.push('/visitenkarten'));
  const create = () => {
    countButton('kamera-seitenleiste', appLook.look);
    (state?.onCreatePress ?? (() => router.dismissTo(feedHref({ erstellen: '1' }))))();
  };

  return (
    // Rollt, wenn das Fenster niedriger ist als die Leiste: „Posten“ bleibt dann unten erreichbar
    <ScrollView
      style={[styles.side, wide ? styles.sideWide : styles.sideRail]}
      contentContainerStyle={[styles.sideContent, wide ? styles.sideContentWide : styles.sideContentRail, wide && grow ? { paddingRight: SIDE_RIGHT + grow } : null]}
      showsVerticalScrollIndicator={false}
      accessibilityRole="tablist"
    >
      {/* Sektor 1, Kopf: Logo auf Zeile 1, auf der Höhe der Schalter */}
      {/* Wortbildmarke: Kater und Schriftzug, schmal nur der Kater (Daria, 2026-11-29: „Since we dont see the cat right
          now we could as well see a logotype with Cat“). Der Kater kommt aus `KaterCircle`, in jedem Look in seiner Fassung. */}
      <View style={[styles.brand, wide && styles.brandWide]} accessibilityRole="header" accessibilityLabel="KiezCoins">
        <KaterCircle size={BRAND_CAT} />
        {wide ? <Wordmark initial={false} /> : null}
      </View>
      {/* Sektor 2, Navigation: beginnt auf Zeile 2, auf einer Linie mit dem Inhalt und der rechten Spalte */}
      {routineOn ? (
        <NavItem wide={wide} icon="calendar" label={t('Routine')} role={color.nav.calendar} selected={routineActive} onPress={toRoutine} />
      ) : null}
      <NavItem wide={wide} icon="feed" label={t('Feed')} role={color.nav.feed} selected={feedOn} onPress={toFeed} />
      {/* Reihenfolge (2026-11-29, 02.12.2026): Routine und Feed oben, unten Chats, „Was Du so machst“ und das Menü.
          Dazwischen von Gemeinsamem zu dem, was andere von Dir sehen: Gruppen, Schaufenster, Visitenkarten, jeweils
          als Liste im Muster von „Deine Gruppen“ (Daria, 02.12.2026). Am Handy bleiben die drei im Menü. */}
      {groupsOn ? (
<SideEntry
          wide={wide}
          icon="behausung"
          label={t('Deine Gruppen')}
          otherLabel={t('Deine anderen Gruppen')}
          selected={active === 'groups'}
          atList={focus?.area === 'groups' && focus.name === null}
          name={focus?.area === 'groups' ? focus.name : null}
          open={focusGroup ? { icon: 'feed', onPress: () => router.push(groupFeedHref(focusGroup, groups)) } : undefined}
          onPress={toGroups}
        />
      ) : null}
      {showcaseOn ? (
<SideEntry
          wide={wide}
          icon="village"
          label={showcaseLabel}
          otherLabel={t('Deine anderen Schaufenster')}
          selected={active === 'showcase'}
          atList={focus?.area === 'showcase' && focus.name === null}
          name={focus?.area === 'showcase' ? focus.name : null}
          onPress={toShowcase}
        />
      ) : null}
      {showcaseOn ? (
<SideEntry
          wide={wide}
          icon="business-card"
          label={t('Deine Visitenkarten')}
          otherLabel={t('Deine anderen Visitenkarten')}
          selected={active === 'card'}
          atList={focus?.area === 'card' && focus.name === null}
          name={focus?.area === 'card' ? focus.name : null}
          onPress={toCard}
        />
      ) : null}
      <NavItem
        wide={wide}
        icon="message"
        label={t('Chats & Freund:innen')}
        accessibilityLabel={unread ? t('Chats, {n} ungelesen', { n: unread }) : requests ? t('Chats, neue Freundschaftsanfrage') : t('Chats & Freund:innen')}
        role={color.nav.chat}
        selected={active === 'chat'}
        dot={!!(unread || requests)}
        count={unread}
        onPress={toChat}
      />
      {/* „Was Du so machst“: am Handy führt das Logo über dem Feed dorthin, hier steht es in der Leiste,
          als vorletztes vor dem Menü (Daria, 02.12.2026) */}
      <NavItem
        wide={wide}
        glyph={(tint) => <CrownIcon height={Math.round((sideNav.crown === 'line' ? size.icon * LINE_SCALE : 30) * (sideNav.iconBalance.crown ?? 1))} fill={tint} />}
        label={t('Was Du so machst')}
        role={color.nav.calendar}
        selected={active === 'reise'}
        onPress={toMe}
      />
      <NavItem wide={wide} icon="burger" label={t('Menü')} role={color.nav.menu} selected={active === 'menu'} onPress={toMenu} />
      {/* Sektor 3, Handlung: „Posten“ steht für sich unten, getrennt vom Menü (Daria, 2026-11-28: „Wieso ist nicht
          eindeutig klar, wo das Menu anfängt?“) */}
      <View style={styles.spring} />
      <View ref={anchorRef}>
      {/* Die Hauptfunktion des Bereichs steht immer hier, in derselben Form (Daria, 2026-11-29: „Neue Erinnerung und
          etwas Posten erscheinen abwechselnd sehen aber gleich aus“): in der Routine „Neue Erinnerung“, sonst „Etwas posten“ */}
      {routineOn && routineActive ? (
        <NavItem
          wide={wide}
          filled
          icon="plus"
          label={t('Neue Erinnerung')}
          role={color.nav.create}
          selected={false}
          onPress={() => {
            countButton('plus-seitenleiste', appLook.look);
            router.push('/routine/new');
          }}
        />
      ) : active === 'card' ? null : (
        // Auf der eigenen Visitenkarte kein „Etwas posten“: Dort geht es ums Teilen der Karte, nicht um Posts
        // (Daria, 02.12.2026: „Etwas posten hier nicht anzeigen“)
        <NavItem wide={wide} filled icon="camera" label={t('Etwas posten')} accessibilityLabel={t('Challenge erstellen')} role={color.nav.create} selected={false} onPress={create} />
      )}
      </View>
    </ScrollView>
  );
}

function NavItem({
  wide,
  filled = false,
  icon,
  glyph,
  label,
  accessibilityLabel,
  role,
  selected,
  dot = false,
  count = 0,
  onPress,
  back = false,
  lit = false,
  tone,
  indent = false,
}: {
  wide: boolean;
  /** Hauptaktion: voll in ihrer Farbe gefüllt */
  filled?: boolean;
  icon?: IconName;
  /** Eigenes Zeichen statt eines Icons, bekommt die Farbe des Eintrags */
  glyph?: (tint: string) => ReactNode;
  label: string;
  accessibilityLabel?: string;
  role: string;
  selected: boolean;
  dot?: boolean;
  /** Ungelesene Nachrichten: Zahl im Zeichen am Icon oder am Ende der Zeile (UnreadBadge) */
  count?: number;
  onPress: () => void;
  /**
   * Zurück zur Übersicht (Daria, 02.12.2026): Pfeil nach links vor dem Text, kein Icon dahinter, Fläche wie beim Hover.
   * Steht über dem gewählten Eintrag, z. B. „‹ Andere Schaufenster“ über „Maria Arkadieff“.
   */
  back?: boolean;
  /** Fläche wie beim Hover, auch ohne Zeiger */
  lit?: boolean;
  /** Farbe des Markers wie bei diesem Icon, für Einträge ohne Icon (der gewählte Name) */
  tone?: IconName;
  /** Eingerückt unter einem Zurück-Eintrag: Der Name beginnt dort, wo dessen Text beginnt */
  indent?: boolean;
}) {
  const tint = filled ? color.nav.onCreate : selected ? (sideNav.selectedInRole ? role : color.text.primary) : color.nav.icon;
  const ink = filled ? color.nav.onCreate : selected ? (sideNav.selectedInRole ? role : color.text.primary) : color.text.primary;
  const marked = sideNav.selection === 'marker';
  // Klartext (Daria, 2026-11-29): Hauptknopf in der gezeichneten Form, Gewähltes mit einem Marker unter Icon und Text
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(false);
  const drawnFill = sideNav.main === 'drawn' && filled;
  // Mit Namen steht die Zahl am Ende der Zeile wie in Slack oder Gmail (UnreadBadge, Fassung `countLine`)
  const countAtEnd = dot && wide && count > 0;
  const labelText = (
    <Text style={[styles.label, sideNav.labelFirst && styles.labelCentered, { color: ink }]} numberOfLines={1}>
      {label}
    </Text>
  );
  return (
    <Pressable
      // Immer messen, auch wenn der Look gerade keine gezeichnete Form will: Beim Wechsel ohne Neuladen (Mono → Kiez) fehlte
      // sonst die Größe, und „Etwas posten“ stand weiß ohne Fläche da (Daria, 2026-11-30: „Uuups“)
      onLayout={filled ? (e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }) : undefined}
      accessibilityRole={filled ? 'button' : 'tab'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={filled ? undefined : { selected }}
      onPress={onPress}
      onHoverIn={marked ? () => setHover(true) : undefined}
      onHoverOut={marked ? () => setHover(false) : undefined}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.item,
        wide ? styles.itemWide : styles.itemRail,
        filled && sideNav.main === 'solid' && { backgroundColor: role },
        drawnFill && wide && styles.itemCentered,
        marked && !filled && wide && styles.itemHug,
        marked && !filled && styles.itemMarker,
        (hovered || lit) && !selected && !filled && !marked && styles.itemHover,
        indent && wide && styles.itemIndent,
        // Mono: „Etwas posten“ im Verlauf zeigt beim Zeigen eine Linie (Daria, 2026-11-30: „On Hover hier was machen, am
        // Besten einfach Stroke?“)
        hovered && filled && (sideNav.main === 'fancy' ? styles.filledHoverLine : styles.filledHover),
        selected && !marked && { backgroundColor: color.nav.selectedFill ?? withAlpha(role, 0.16), borderColor: color.nav.selectedLine ?? 'transparent' },
        pressed && styles.pressed,
      ]}
    >
      {/* Mono: Hauptaktion im Verlauf für Aufmerksamkeit (FancyFill.tsx) */}
      {filled && sideNav.main === 'fancy' ? <View style={styles.fancy} pointerEvents="none"><FancyFill /></View> : null}
      {drawnFill && box.w ? (
        <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path d={handShapePath(box.w, box.h)} fill={role} />
        </Svg>
      ) : null}
      {/* Gewählt und Hover in einer Form, dem Markerstrich (Daria, 2026-11-29: „Why round again“) */}
      {marked && !filled && (selected || hover || lit) ? (
        <View style={[styles.marker, selected && markerOf(icon ?? tone) ? { backgroundColor: markerOf(icon ?? tone) } : null, !selected && styles.markerHover]} pointerEvents="none" />
      ) : null}
      {/* In einer View: Ein bloßes SVG läge im Web unter dem Marker (absolut gestellt) */}
      {back ? (
        <View>
          <Icon name="chevron-left" size={size.icon} color={tint} />
        </View>
      ) : null}
      {/* Icon vor dem Namen in fester Breite, die Namen stehen bündig (Daria, 02.12.2026: „Icons auch im Hauptmenu
          wieder links“). Mit `sideNav.labelFirst` stünde der Text zuerst. */}
      {wide && (sideNav.labelFirst || !(icon || glyph)) ? labelText : null}
      {/* Feste Breite für jedes Icon, damit die Namen bündig stehen: Die Kiez-Icons sind unterschiedlich breit */}
      {icon || glyph || dot ? (
        <View style={styles.iconBox}>
          {/* Krone und Menü auf die Höhe der Flächen-Icons (`sideNav.iconBalance`); die Flächen-Icons selbst füllen seit 2026-12-23 das Raster an der Quelle */}
          {glyph ? glyph(tint) : icon ? <Icon name={icon} size={size.icon * (sideNav.iconBalance[icon] ?? 1)} color={tint} /> : null}
          {dot && !countAtEnd ? <UnreadBadge count={count} ring={color.bg.screen} style={styles.badgeAt} /> : null}
        </View>
      ) : null}
      {wide && !sideNav.labelFirst && (icon || glyph) ? labelText : null}
      {countAtEnd ? <UnreadCount count={count} /> : null}
    </Pressable>
  );
}

/**
 * Flaches Logo ohne Kater (Daria, 2026-11-28: „flaches Logo, bitte Logo ohne Katzenbild, da der Kater ja rechts
 * rumschwirrt“): nur die Buchstaben der Wortbildmarke, in der Farbe des Schriftzugs im jeweiligen Look. In der schmalen
 * Leiste steht nur das K, in derselben Größe wie im ganzen Schriftzug.
 */
function Wordmark({ initial }: { initial: boolean }) {
  const letters = initial ? WORDMARK_LETTERS.slice(0, 1) : WORDMARK_LETTERS;
  const left = initial ? letters[0].x0 : WORDMARK_LEFT;
  const w = (initial ? letters[0].x1 : WORDMARK_RIGHT) - left;
  const h = WORDMARK_BOTTOM - WORDMARK_TOP;
  const fill = color.brand.wordmark ?? color.brand.wordmarkOriginal;
  return (
    <Svg width={(WORDMARK_HEIGHT * w) / h} height={WORDMARK_HEIGHT} viewBox={`${left} ${WORDMARK_TOP} ${w} ${h}`}>
      {letters.map((l, i) => (
        <Path key={i} d={l.d} fill={fill} />
      ))}
    </Svg>
  );
}
/** Farbcode des Markers je Bereich (tokens.ts, `nav.markerFeed`, `nav.markerChat`, `nav.markerGroups`), sonst Senf */
// Schaufenster und Digitale Visitenkarte tragen Lila wie Gruppen und Chats: Sie gehören zu Friendship (Designsystem,
// „Drei Themes“). Senf hinter der Visitenkarte las Daria als Signalfarbe (2026-12-01: „Signalfarbe 🙂“).
const markerOf = (icon?: IconName) =>
  icon === 'feed'
    ? color.nav.markerFeed
    : icon === 'message'
      ? color.nav.markerChat
      : icon === 'behausung' || icon === 'village' || icon === 'business-card'
        ? color.nav.markerGroups
        : undefined;
const WORDMARK_HEIGHT = 30;
/** Kater der Wortbildmarke: so hoch wie ein Eintrag ohne Rand */
const BRAND_CAT = 44;

/** Schmale Icon-Leiste: Einträge 48 breit, je 24 Luft zum Fensterrand und zur Mitte */
const SIDE_RAIL = 96;
/** Höhe jedes Eintrags, schmal zugleich seine Breite */
const ITEM = 48;
/**
 * Rand über dem Icon eines Eintrags der Leiste: Ohne Hover beginnt der Eintrag sichtbar erst hier. Die gezeichneten Icons
 * sind sichtbar höher als `size.icon`, gemessen 26 (Kalender) bis 28 (Herz), siehe `sideNav.iconBalance`.
 */
const ITEM_ICON_INSET = Math.round((ITEM - 26) / 2);
/** Breite des Icon-Felds: Platz für das breiteste Kiez-Icon */
const ICON_BOX = 40;
/** Längster Name in der Leiste, danach wird gekürzt */
const LABEL_MAX = 230;

/** Abstand im Desktop-Raster: zwischen Seitenleiste, Spalten, rechter Spalte und Fensterrand */
export const GRID = space[48];
/** Zeile 2 des Rasters: 28 px Rand, 48 px Schalter, 48 px Abstand. Hier beginnen „Posten“, der Inhalt und die rechte Spalte. */
/** Seitenrand am Desktop (`usePageGutter`, Rolle `gutter` der Klasse Weit) */
const PAGE_GUTTER_DESK = gapsFor(1).gutter;
const OPTICAL_SHIFT = space[24];
const COLUMN_AIR = DESKTOP_COLUMN_AIR;
const SIDE_AIR = DESKTOP_SIDE_AIR;
/** Abstand von der Trennlinie bis zum Text der rechten Spalte */
export const ASIDE_PAD = GRID - PAGE_GUTTER_DESK + SIDE_AIR;
/** So weit darf Inhalt der rechten Spalte über ihre Kante ragen (schräge Knöpfe, Schatten), kleiner als der Rand außen */
const ASIDE_BLEED = space[16];
/** Innenabstand der Einträge (`itemWide`, `itemHug`): Ihr Rahmen reicht so weit über Icon und Text hinaus */
const ITEM_PAD = space[8];
// Rechts in der Leiste 24 bis zur Trennlinie, plus der unsichtbare Rahmen der Einträge als optischer Ausgleich
// (Daria, 2026-12-01: „die de fakto Breite dieses Buttons … ausgleichen, indem Du dem leeren Space ganz rechts auf der
// linken Seite diese Länge zusätzlich gibst“)
const SIDE_RIGHT = GRID - PAGE_GUTTER_DESK + ITEM_PAD + SIDE_AIR;
export const ROW_TWO = space[24] + space[4] + space[48] + GRID;

const styles = themed(() => StyleSheet.create({
  window: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  frame: { flex: 1, flexDirection: 'row', backgroundColor: color.bg.screen, ...groundStyle },
  // Sehr breite Fenster: Das Raster bleibt gleich, das Ganze steht mittig (wie bei großen Netzwerken üblich)
  // Ohne rechte Spalte wirkt rechts mehr Luft, obwohl beide Seiten gleich sind (Daria, 2026-12-01: „nur ist rechts mehr
  // platz als links?“, dann „Ja, gib dieser Layout Vorlage etwas padding“): optischer Ausgleich, das Ganze rückt 24 px
  // nach rechts (48 links, mittig verteilt)
  frameNoAside: { paddingLeft: OPTICAL_SHIFT * 2 },
  frameGrid: { width: '100%', maxWidth: DESKTOP_FRAME_MAX, alignSelf: 'center', justifyContent: 'center' },
  stage: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  // Über der rechten Spalte: Was aus dem Inhalt herausragt, z. B. die verschobene Pille „Kalender“, liegt darüber und
  // bleibt greifbar (Daria, 2026-11-30: „lässt sich grad net schieben, z Index?“). Die Spalten selbst überlappen sich nicht.
  column: { flex: 1, zIndex: 1 },
  // Mehr Luft zwischen der Trennlinie der Seitenleiste und dem Inhalt (Maria, 2026-12-21: „ein wenig mehr space horizontal“)
  // Links und rechts gleich viel (Maria, 2026-12-21: „Ist Space auf beiden Seiten?“), bis zu beiden Trennlinien
  columnNav: { paddingLeft: COLUMN_AIR, paddingRight: COLUMN_AIR },
  // Ein Raster (Daria, 2026-11-28: „Kein richtiges / stimmiges Grid“): Seitenleiste, Spalten und rechte Spalte liegen
  // überall 48 px auseinander, auch zum Fensterrand. Seiten bringen ihren Rand selbst mit (`usePageGutter`, am
  // Desktop 24), deshalb hier 24.
  stageGrid: { justifyContent: 'flex-start', ...(Platform.OS === 'web' ? ({ transitionProperty: 'max-width', transitionDuration: '320ms', transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)' } as object) : null) },
  aside: {
    // Über der Rollfläche der Mitte, die für den Rollbalken bis zum Fensterrand unter der Spalte hindurchreicht: Ohne
    // eigene Ebene fing sie Tipps auf die Spalte ab (Daria, 2026-11-30: leere Tage rechts ließen sich nicht antippen)
    zIndex: 1,
    width: DESKTOP_ASIDE_WIDTH + ASIDE_PAD,
    marginLeft: 'auto',
    marginRight: GRID,
    // Dieselbe leise Linie wie rechts an der Seitenleiste (Maria, 2026-12-21: „gern auch hier diese ganz leise Linie wie links“)
    borderLeftWidth: stroke.thin,
    borderLeftColor: color.line.hairline,
    // Gleitet wie das Raster, wenn die Mitte Platz abgibt (setAsideExtra)
    ...(Platform.OS === 'web' ? ({ transitionProperty: 'width', transitionDuration: '320ms', transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)' } as object) : null),
  },
  // Obere Zelle: Inhalt der Seite. Füllt, was die untere übrig lässt; ihr Inhalt rollt in seiner eigenen Fläche.
  asideTop: {
    position: 'static',
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 0,
    paddingTop: ROW_TWO,
    // Nur senkrecht: Mit `overflowY` allein macht der Browser auch waagerecht `auto`, und Kästen, die ein paar Pixel über
    // die Kante ragen, ließen die Zelle seitlich scrollen (Maria, 2026-12-21: „horizontale Scrollbarkeit … unnütz“)
    ...(Platform.OS === 'web' ? ({ overflowY: 'auto', overflowX: 'hidden' } as object) : null),
    // Eine Rollfläche schneidet auch waagerecht ab. Damit schräge Knöpfe („Neu anfangen“) und Schatten ganz zu sehen
    // sind, reicht die Fläche rechts um `ASIDE_BLEED` in den Rand hinein, der Inhalt behält seine Breite (Maria,
    // 2026-12-21: „Bitte keine overflow-hidden“)
    paddingRight: ASIDE_BLEED,
    marginRight: -ASIDE_BLEED,
  },
  // Obere Zelle außen: füllt, was die untere übrig lässt. Ohne Inhalt (nur eine Konversation) bleibt sie als Platz stehen.
  asideTopEmpty: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  // Untere Zelle: so hoch wie die Konversation, höchstens `DOCK_MAX`. Unten auf der Linie von „Etwas posten“ links.
  dock: {
    flexShrink: 0,
    paddingBottom: space[24] + space[4],
    ...(Platform.OS === 'web'
      ? ({ overflowY: 'auto', overflowX: 'hidden', transitionProperty: 'max-height', transitionDuration: '320ms', transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)' } as object)
      : null),
  },
  // Geteilt wie die Spalten: dieselbe leise Linie, darunter Luft wie über dem Inhalt
  dockSplit: { borderTopWidth: stroke.thin, borderTopColor: color.line.hairline, paddingTop: space[24] },
  dockOff: { display: 'none' },
  side: {
    flexGrow: 0,
    flexShrink: 0,
    borderRightWidth: stroke.thin,
    borderRightColor: color.line.hairline,
  },
  sideContent: {
    flexGrow: 1,
    paddingTop: space[20],
    paddingBottom: space[24] + space[4],
    gap: space[4],
  },
  // Spiegelbild der rechten Spalte (Daria, 2026-11-29: „Huch das Layout ist ja wieder kaputt“): Marker und „Posten“
  // 48 px vom Fensterrand, wie rechts der Kasten des Katers.
  // Rechts 24 bis zur Trennlinie, dahinter 24 Seitenrand: 48 vom breitesten Eintrag bis zum Inhalt
  sideContentWide: { paddingLeft: GRID, paddingRight: SIDE_RIGHT },
  sideContentRail: { alignItems: 'center' },
  // Keine feste Breite: Die Leiste nimmt die Breite ihres breitesten Eintrags (siehe DesktopFrame)
  sideWide: {},
  sideRail: { width: SIDE_RAIL },
  // Zeile 1 des Rasters: Logo auf der Höhe der Schalter. Darunter 48 px, dann beginnt Zeile 2, auf einer Linie mit der
  // ersten Reihe Posts und dem Kater rechts (Daria, 2026-11-28). Gemessen wird der erste Eintrag ohne Hover, also an
  // seinem Icon, nicht am unsichtbaren Rahmen (Maria, 2026-12-21: „bei Buttons wird die Höhe immer im
  // nicht-hover-Zustand gemessen“). Deshalb rückt die Liste um den Rand über dem Icon höher.
  brand: { height: ITEM, justifyContent: 'center', marginTop: space[8], marginBottom: GRID - space[4] - ITEM_ICON_INSET },
  brandWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: space[12] },
  spring: { flex: 1, minHeight: space[24] },
  // Ebene der abgelegten Pille über dem ganzen Fenster; lässt Klicks daneben durch
  pillLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 30 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ITEM,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
    borderColor: 'transparent',
  },
  itemWide: { gap: space[8], paddingHorizontal: ITEM_PAD },
  itemRail: { width: ITEM, justifyContent: 'center' },
  itemHover: { backgroundColor: hoverTone() },
  // Klartext: Der Eintrag hat die Ecken des Markers, damit der Tastatur-Fokus (Linie in Tinte, public/index.html) dieselbe
  // Form zeigt wie Gewählt und Hover (Daria, 2026-11-29: „Form bitte an die organische Hover- und Selectedform anpassen“)
  itemMarker: {
    borderTopLeftRadius: markerShape.borderTopLeftRadius,
    borderTopRightRadius: markerShape.borderTopRightRadius,
    borderBottomRightRadius: markerShape.borderBottomRightRadius,
    borderBottomLeftRadius: markerShape.borderBottomLeftRadius,
  },
  itemCentered: { justifyContent: 'center' },
  // Unter „‹ Andere …“: Der Name beginnt unter dem Text, nicht unter dem Pfeil (Pfeil 24, Abstand 8)
  itemIndent: { marginLeft: size.icon + space[8] },
  /** Klartext: Eintrag so breit wie Icon und Text, damit der Marker nur darunter liegt */
  // Links und rechts dieselbe Luft (Daria, 2026-11-29: „Wieso rechts so viel mehr Platz als links?“). Die Form lebt
  // von den ungleichen Ecken des Markers, nicht von ungleichem Abstand.
  itemHug: { alignSelf: 'flex-start', paddingHorizontal: ITEM_PAD },
  labelCentered: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  /** Marker wie mit dem Textmarker gezogen: ungleiche Ecken, leicht schräg (Daria, 2026-11-29: „Eckiger“) */
  marker: { position: 'absolute', top: 2, bottom: 2, left: 0, right: 0, backgroundColor: color.nav.selectedFill, ...markerShape },
  markerHover: { backgroundColor: hoverTone() },
  filledHover: { opacity: 0.9 },
  filledHoverLine: { borderColor: color.text.primary },
  fancy: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.full, overflow: 'hidden' },
  // Klartext: Schrift im Gewicht des Icon-Strichs (Daria, 2026-11-29: „Schrift eventuell in Hinblick auf Stärke
  // anpassen“). Strich 1,5 pt neben 16 bis 18 px Schrift: Space Grotesk Medium, SemiBold wirkte schwerer als das Icon.
  // Lange Namen werden gekürzt statt umgebrochen (Daria, 02.12.2026: „im Zweifelsfall auf truncate stellen“), etwa der
  // Name einer offenen Gruppe. Die Leiste wird höchstens so breit, dass „Deine anderen Visitenkarten“ noch passt.
  label: { ...text.bodyStrong, ...(sideNav.labelMedium ? { fontFamily: font.medium } : null), flexShrink: 1, maxWidth: LABEL_MAX },
  pressed: { opacity: 0.6 },
  // Klartext: Das Icon steht hinter dem Text und braucht keine feste Breite für bündige Namen; mit fester Breite
  // blieb rechts neben schmalen Icons Luft im Marker
  iconBox: { ...(sideNav.labelFirst ? null : { width: ICON_BOX }), alignItems: 'center', justifyContent: 'center' },
  // Zeichen für Ungelesenes oben rechts am Icon, es wächst nach rechts (UnreadBadge)
  badgeAt: { top: -6, left: '55%' },
}));
