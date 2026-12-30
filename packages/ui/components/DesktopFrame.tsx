import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { color, groundStyle, space, stroke, themed } from '@kiezcoins/ui/theme/tokens';
import { DESKTOP_ASIDE_WIDTH, DESKTOP_FRAME_MAX, useDesktop } from '@kiezcoins/ui/theme/layout';
import { usePillDockHeight } from '@kiezcoins/ui/components/FloatingPill';
import {
  ASIDE_PAD,
  COLUMN_AIR,
  DOCK_MAX,
  DOCK_MIN_WIDTH,
  GRID,
  PAGE_GUTTER_DESK,
  ROW_TWO,
  innerGrow,
  readAsideExtra,
  readAsideFit,
  readAsideHost,
  readAsideUsed,
  readDockHost,
  readDockUsed,
  setAsideHost,
  setColumnFrame,
  setDockHost,
  setDockReady,
  setPillHost,
  subscribeAside,
  subscribeDock,
  subscribeExtra,
  subscribeFit,
} from '@kiezcoins/ui/components/desktopColumns';

/**
 * Layout-Vorlage „Desktop-Raster“ (Daria, 2026-11-28 bis Maria, 2026-12-21; seit 2026-12-29 im Paket, Maria: „Bitte alle
 * Layout-Vorlagen im Package aufbewahren.“). Jede App des Pakets nimmt diesen Rahmen und bringt nur ihre Seitenleiste mit.
 */

/** Schmale Icon-Leiste: Einträge 48 breit, je 24 Luft zum Fensterrand und zur Mitte */
export const DESKTOP_RAIL_WIDTH = 96;
/** Höhe jedes Eintrags der Seitenleiste, schmal zugleich seine Breite */
export const DESKTOP_RAIL_ITEM = 48;
const SIDE_RAIL = DESKTOP_RAIL_WIDTH;
const ITEM = DESKTOP_RAIL_ITEM;
const OPTICAL_SHIFT = space[24];
/** So weit darf Inhalt der rechten Spalte über ihre Kante ragen (schräge Knöpfe, Schatten), kleiner als der Rand außen */
const ASIDE_BLEED = space[16];

/** Höchstens so weit darf eine Rollfläche vor der rechten Kante der Spalte enden, damit ihr Balken an den Fensterrand rückt */
const EDGE_SLACK = 16;

/**
 * Rahmen am Desktop: links die Seitenleiste der App (`side`), in der Mitte die Seite in der Breite `width`, rechts die
 * Spalte, in die die vordere Seite etwas legen kann (`DesktopAside`), darunter Konversationen (`DesktopDock`). Ohne
 * `nav` (ohne Konto, Abläufe) nur die Mitte. Unter `DESKTOP_FROM` nur der Inhalt.
 */
export function DesktopFrame({
  children,
  nav: navWanted,
  width,
  side,
  railed = false,
}: {
  children: ReactNode;
  /** Seitenleiste und rechte Spalte zeigen */
  nav: boolean;
  /** Breite der Mitte ohne Luft */
  width: number;
  /** Seitenleiste der App: `wide` mit Namen, sonst Icon-Leiste; `grow` wächst innen mit sehr breiten Fenstern */
  side: (p: { wide: boolean; grow: number }) => ReactNode;
  /**
   * Schalter „eingefahren“ (Vorlage `DesktopSide`, Maria 2026-12-29): Die Seitenleiste ist auch bei genug Platz die
   * schmale Icon-Leiste. Ohne ihn entscheidet allein die Fensterbreite (KiezCoins).
   */
  railed?: boolean;
}) {
  const { desktop, wideNav, labels: roomForLabels } = useDesktop();
  const labels = roomForLabels && !railed;
  const asideUsed = useSyncExternalStore(subscribeAside, readAsideUsed, () => false);
  const extra = useSyncExternalStore(subscribeExtra, readAsideExtra, () => 0);
  const fit = useSyncExternalStore(subscribeFit, readAsideFit, () => 0);
  const dockUsed = useSyncExternalStore(subscribeDock, readDockUsed, () => false);
  // Platz unten für die angedockte Pille, damit der Inhalt über ihr endet statt unter ihr
  const pillDock = usePillDockHeight();
  const { width: windowWidth } = useWindowDimensions();
  const nav = desktop && navWanted;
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
    const top = readAsideHost();
    const bottom = readDockHost();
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
      {nav ? side({ wide: labels, grow }) : null}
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
  // Ebene der abgelegten Pille über dem ganzen Fenster; lässt Klicks daneben durch
  pillLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 30 },
}));
