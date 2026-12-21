import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, Notice } from './Content';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';
import { themed, color, space, groundStyle } from '../theme/tokens';
import { t } from '../data/texts';
import { useDesktop, usePageGutter } from '../theme/layout';
import { GRID, useAsideHost, useColumnFrame } from './DesktopNav';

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
  const { desktop } = useDesktop();
  const column = useColumnFrame();
  const aside = useAsideFrame(desktop);
  const gutter = usePageGutter();
  const nodes: ReactNode[] = [];
  items.forEach((item, i) => {
    const prev = items[i - 1];
    // Wechsel der Seite wie im Chat (SetupSteps), dieselbe Seite direkt darunter
    const gap = !prev ? undefined : fromUs(prev) === fromUs(item) ? styles.same : styles.change;
    nodes.push(
      <View key={i} style={gap}>
        {'app' in item ? (
          <Notice message={item.app} />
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
  // Inhalt (Maria, 2026-12-20: „seltsames Layout“). Hat die Seite eine rechte Spalte, steht sie unten in ihr, bündig mit
  // deren Text (Maria, 2026-12-21: „rechts in der gleichen Spalte wie das kleine Menü, ist ja auch ne Art Helper“) und
  // über deren ganze Breite, damit lange Wörter nicht mehrfach trennen („Umbruch“). Ohne rechte Spalte unten in der
  // Inhaltsspalte, bündig mit deren Seitenrand.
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
        ? { left: column.left + gutter - space[16], width: column.width - 2 * gutter + 2 * space[16], right: 'auto' as const }
        : null;
  const place = side
    ? [side, position === 'top' ? { top: space[24] } : { bottom: space[24] }]
    : position === 'top'
      ? { top: insets.top + space[8] }
      : { bottom: tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12] };
  return (
    <View style={[styles.wrap, place]} pointerEvents="box-none">
      <View style={[styles.panel, desktop && aside ? { paddingLeft: aside.left - aside.edge } : null]}>{nodes}</View>
    </View>
  );
}

/**
 * Breite des Textes der Konversation in der rechten Spalte. Die Spalte ist so schmal wie ihr Inhalt (`setAsideFit`, auf
 * Dein Konto rund 200 px), dort trennte fast jede Zeile. Die Konversation nimmt deshalb den Platz bis zum Raster am
 * Fensterrand, höchstens diese Breite.
 */
const ASIDE_CONVERSATION_MAX = 320;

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
  change: { marginTop: CHAT_GAP_CHANGE },
  same: { marginTop: CHAT_GAP_SAME },
}));
