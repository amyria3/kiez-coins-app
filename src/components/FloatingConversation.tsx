import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, Notice } from './Content';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';
import { themed, color, space } from '../theme/tokens';
import { t } from '../data/texts';

/** Nachricht der App (links, Krabbe) oder Antwort der Person zum Antippen (rechts) */
export type ConversationItem =
  | { app: string }
  | { reply: string; onPress: () => void; sent?: boolean };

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
 */
export function FloatingConversation({ items, onClose }: { items: ConversationItem[]; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const nodes: ReactNode[] = [];
  items.forEach((item, i) => {
    const prev = items[i - 1];
    // Wechsel der Seite wie im Chat (SetupSteps), dieselbe Seite direkt darunter
    const gap = !prev ? undefined : ('app' in prev) === ('app' in item) ? styles.same : styles.change;
    nodes.push(
      <View key={i} style={gap}>
        {'app' in item ? (
          <Notice message={item.app} />
        ) : (
          <ChatReply label={item.reply} sent={!!item.sent} onPress={item.onPress} />
        )}
      </View>,
    );
  });
  const last = items[items.length - 1];
  const open = last && !('app' in last) && !last.sent;
  nodes.push(
    <View key="schliessen" style={open ? styles.same : styles.change}>
      <ChatReply label={t('Konversation schließen')} sent={false} onPress={onClose} />
    </View>,
  );
  return (
    <View style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12] }]} pointerEvents="box-none">
      <View style={styles.panel}>{nodes}</View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { position: 'absolute', left: space[16], right: space[16], zIndex: 20 },
  panel: { backgroundColor: color.bg.screen, paddingVertical: space[12] },
  change: { marginTop: CHAT_GAP_CHANGE },
  same: { marginTop: CHAT_GAP_SAME },
}));
