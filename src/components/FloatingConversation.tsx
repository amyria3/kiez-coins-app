import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, Notice } from './Content';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';
import { themed, color, space, groundStyle } from '../theme/tokens';
import { t } from '../data/texts';
import { useDesktop, usePageGutter } from '../theme/layout';
import { useColumnFrame } from './DesktopNav';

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
  // Inhalt (Maria, 2026-12-20: „seltsames Layout“), in der Ecke rechts über die rechte Spalte („brauchen dafür einen
  // besseren Platz“). Sie steht deshalb unten in der Inhaltsspalte, bündig mit deren Seitenrand.
  const inColumn = desktop && column;
  const side = inColumn
    ? { left: column.left + gutter - space[16], width: column.width - 2 * gutter + 2 * space[16], right: 'auto' as const }
    : null;
  const place = inColumn
    ? [side, position === 'top' ? { top: space[24] } : { bottom: space[24] }]
    : position === 'top'
      ? { top: insets.top + space[8] }
      : { bottom: tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12] };
  return (
    <View style={[styles.wrap, place]} pointerEvents="box-none">
      <View style={styles.panel}>{nodes}</View>
    </View>
  );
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
