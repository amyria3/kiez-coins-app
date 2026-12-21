import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KATER_AVATAR, KaterCard, Notice } from './Content';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';
import { themed, color, space, groundStyle } from '../theme/tokens';
import { t } from '../data/texts';
import { DESKTOP_COLUMN_AIR, useDesktop, usePageGutter } from '../theme/layout';
import { ASIDE_PAD, GRID, useAsideHost, useColumnFrame } from './DesktopNav';
import { usePillDockHeight } from './FloatingPill';

/**
 * Nachricht der App (links, Krabbe), Nachricht des Katers (links, eigener Ton, optional mit Überschrift) oder
 * Antwort der Person zum Antippen (rechts)
 */
export type ConversationItem =
  | { app: string }
  | { kater: string; title?: string }
  | { reply: string; onPress: () => void; sent?: boolean };

const fromUs = (item: ConversationItem) => !('reply' in item);

/**
 * Konversation, die über anderem Inhalt schwebt, z. B. über dem Feed (Maria, 2026-12-20).
 *
 * - Mehrschrittige Interaktionen laufen als Frage und Antwort: die App links (`Notice`), die Person rechts zum
 *   Antippen (`ChatReply`), jedes Ergebnis als nächste Nachricht der App (Maria: „wir wollten für mehrschrittige
 *   Interaktionen immer Frage-Antwort nutzen“).
 * - Endet die Konversation mit einer Nachricht der App, hängt das Bauteil selbst „Konversation schließen“ an
 *   (Maria: „als UX-Direktive in Konversationen hinzufügen, die irgendwie ein anderes Element überlagern“). Wartet
 *   die App noch auf eine Antwort, stehen die Antworten zur Wahl und „Konversation schließen“ darunter.
 * - Eigene Fläche im Grund der Seite, ohne Rand (Maria: „geht es auch ohne den grauen Rand?“), damit der Inhalt
 *   darunter nicht durchscheint. Liegt unten über der Leiste wie die übrigen schwebenden Hinweise.
 * - Geschlossen wird sie nur über diese Antwort, nicht zusätzlich über ein Kreuz: ein Weg, nicht zwei.
 * - Alle vergleichbaren schwebenden Hinweise nutzen dieses Bauteil (Maria: „alle vergleichbaren Elemente sollten sie
 *   auch nutzen“): Einladung angenommen, Home-Bildschirm, neue Version. Sprechen sie bisher als Kater, bleibt der
 *   Kater mit seinem Text der Sprecher.
 * - `position`: unten über der Leiste (Standard), oben unter der Statusleiste, oder `cover` über der ganzen App.
 *   `closable={false}` nur, wenn es ohne die Antwort nicht weitergeht (Pflicht-Update).
 */
export function FloatingConversation({
  items,
  onClose,
  position = 'bottom',
  closable = true,
}: {
  items: ConversationItem[];
  onClose: () => void;
  position?: 'bottom' | 'top' | 'cover';
  closable?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { desktop, wideNav } = useDesktop();
  const column = useColumnFrame();
  const measured = useAsideFrame(desktop);
  const pillDock = usePillDockHeight();
  const aside = measured ?? freeAside(wideNav, column);
  const gutter = usePageGutter();
  // Rechts steht die Krabbe in derselben Spur wie die Hinweise der Seite darüber (`AudienceHint` mit `aside`)
  const slot = desktop ? KATER_AVATAR : undefined;
  const nodes: ReactNode[] = [];
  items.forEach((item, i) => {
    const prev = items[i - 1];
    // Wechsel der Seite wie im Chat (SetupSteps), dieselbe Seite direkt darunter
    const gap = !prev ? undefined : fromUs(prev) === fromUs(item) ? styles.same : styles.change;
    nodes.push(
      <View key={i} style={gap}>
        {'app' in item ? (
          <Notice message={item.app} avatarSlot={slot} />
        ) : 'kater' in item ? (
          <KaterCard floating title={item.title}>
            {item.kater}
          </KaterCard>
        ) : (
          <ChatReply label={item.reply} sent={!!item.sent} onPress={item.onPress} />
        )}
      </View>,
    );
  });
  const last = items[items.length - 1];
  const open = last && 'reply' in last && !last.sent;
  if (closable) {
    nodes.push(
      <View key="schliessen" style={open ? styles.same : styles.change}>
        <ChatReply label={t('Konversation schließen')} sent={false} onPress={onClose} />
      </View>,
    );
  }
  if (position === 'cover') {
    return (
      <View style={[styles.cover, { paddingTop: insets.top + space[8] }]}>
        <View style={styles.panel}>{nodes}</View>
      </View>
    );
  }
  // Am Desktop gibt es keine Leiste unten. Über die ganze Fensterbreite lief die Konversation über Seitenleiste und
  // Inhalt (Maria, 2026-12-20: „seltsames Layout“). Sie steht unten rechts, wo die rechte Spalte ist oder wäre, bündig
  // mit deren Text (Maria, 2026-12-21: „rechts in der gleichen Spalte wie das kleine Menü, ist ja auch ne Art Helper“)
  // und über deren ganze Breite, damit lange Wörter nicht mehrfach trennen („Umbruch“). Das gilt auf jeder Seite, auch
  // ohne rechte Spalte (Maria, 2026-12-21: „Wir hätten Platz rechts … ist das als Prinzip konsistent anwendbar?“).
  // Nur wenn rechts kein Platz ist (unter 1200 px oder zu schmal), unten in der Inhaltsspalte, bündig mit deren Rand.
  const side = !desktop
    ? null
    : aside
      ? // Fläche ab der Trennlinie, Text bündig mit der Spalte: So schaut nichts aus der Spalte daneben hervor (am Feed
        // ragt „Weiterposten“ links über den Text hinaus)
        {
          left: aside.edge,
          width: aside.left - aside.edge + Math.max(aside.width, Math.min(aside.room, ASIDE_CONVERSATION_MAX)) + space[16],
          right: 'auto' as const,
        }
      : column
        ? // Rechts unten in der Inhaltsspalte, so breit wie in der rechten Spalte, nie über zwei Bereiche der Seite (Maria,
          // 2026-12-21 zu „Chats & Freund:innen“: „Wieso über zwei Sektionen hinweg?!“)
          (() => {
            const right = column.left + column.width - gutter + space[16];
            const width = Math.min(column.width - 2 * gutter + 2 * space[16], KATER_AVATAR + space[8] + ASIDE_CONVERSATION_MAX + 2 * space[16]);
            return { left: right - width, width, right: 'auto' as const };
          })()
        : null;
  const place = side
    ? // In der rechten Spalte über einer angedockten Pille (z. B. „Weiterposten“), nicht auf ihr: Am Desktop hat die
      // Konversation keine eigene Fläche mehr, die die Pille verdecken würde
      [side, position === 'top' ? { top: space[24] } : { bottom: aside ? space[24] + pillDock : space[24] }]
    : position === 'top'
      ? { top: insets.top + space[8] }
      : { bottom: tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12] };
  return (
    <View style={[styles.wrap, place]} pointerEvents="box-none">
      <View style={[styles.panel, side && styles.panelDesk, desktop && aside ? { paddingLeft: aside.left - aside.edge } : null]}>{nodes}</View>
    </View>
  );
}

/**
 * Breite des Textes der Konversation in der rechten Spalte. Die Spalte ist so schmal wie ihr Inhalt (`setAsideFit`, auf
 * Dein Konto rund 200 px), dort trennte fast jede Zeile. Die Konversation nimmt deshalb den Platz bis zum Raster am
 * Fensterrand, höchstens diese Breite.
 */
const ASIDE_CONVERSATION_MAX = 320;

/** Schmaler als das trennt der Text fast jede Zeile: Dann bleibt die Konversation in der Inhaltsspalte */
const ASIDE_CONVERSATION_MIN = 240;

/**
 * Lage, die der Text der rechten Spalte hätte, wenn die Seite nichts hineinlegt: Trennlinie am rechten Rand der
 * Inhaltsspalte, Text `ASIDE_PAD` dahinter, Platz bis zum Raster am Fensterrand. `null`, wenn dort zu wenig Platz ist.
 */
function freeAside(wideNav: boolean, column: { left: number; width: number } | null) {
  if (Platform.OS !== 'web' || !wideNav || !column || typeof document === 'undefined') return null;
  const edge = Math.round(column.left + column.width + DESKTOP_COLUMN_AIR);
  const left = edge + ASIDE_PAD;
  const room = Math.round(document.documentElement.clientWidth - GRID - left);
  if (room < ASIDE_CONVERSATION_MIN) return null;
  return { edge, left, width: Math.min(room, ASIDE_CONVERSATION_MAX), room };
}

/**
 * Lage des Textes der rechten Spalte (links, Breite), solange die Seite dort etwas ablegt; sonst `null`. Gemessen am
 * Element, weil die Spalte je Seite und Fensterbreite gleitet (`setAsideFit`, `setAsideExtra`).
 */
function useAsideFrame(desktop: boolean) {
  const host = useAsideHost();
  const [frame, setFrame] = useState<{ edge: number; left: number; width: number; room: number } | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !desktop || !host || typeof ResizeObserver === 'undefined') {
      setFrame(null);
      return;
    }
    const measure = () => {
      const r = host.getBoundingClientRect();
      const cs = getComputedStyle(host);
      const line = parseFloat(cs.borderLeftWidth) || 0;
      const pad = (parseFloat(cs.paddingLeft) || 0) + line;
      const width = r.width - pad - (parseFloat(cs.paddingRight) || 0);
      // Ohne Inhalt ist die Spalte nur Rand (schmaler als ihr Text): dann zählt sie nicht
      const left = Math.round(r.left + pad);
      // Platz bis zum Raster am rechten Fensterrand (GRID)
      const room = Math.round(document.documentElement.clientWidth - GRID - left);
      const next = host.childElementCount > 0 && width > 120 ? { edge: Math.ceil(r.left + line), left, width: Math.round(width), room } : null;
      setFrame((prev) => (prev && next && prev.edge === next.edge && prev.left === next.left && prev.width === next.width && prev.room === next.room ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    const mo = new MutationObserver(measure);
    mo.observe(host, { childList: true });
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [desktop, host]);
  return frame;
}

const styles = themed(() => StyleSheet.create({
  // Fläche über die volle Breite, Rand innen: sonst schauen Ränder des Inhalts darunter seitlich hervor
  wrap: { position: 'absolute', left: 0, right: 0, zIndex: 20 },
  // Deckt die ganze App ab, z. B. wenn diese Version zu alt ist und das Update Pflicht ist
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 30,
    backgroundColor: color.bg.screen,
    ...groundStyle,
  },
  panel: { backgroundColor: color.bg.screen, paddingVertical: space[12], paddingHorizontal: space[16] },
  // Am Desktop ohne eigene Fläche: Unten rechts liegt nichts, das sie verdecken müsste, und ein Kasten ohne Funktion
  // stand sichtbar im Grund (Maria, 2026-12-21: „Welche Funktion erfüllt hier der graue Block? Richtig, keine“)
  panelDesk: { backgroundColor: 'transparent', paddingVertical: 0 },
  change: { marginTop: CHAT_GAP_CHANGE },
  same: { marginTop: CHAT_GAP_SAME },
}));
