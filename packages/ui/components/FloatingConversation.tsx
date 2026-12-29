import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@kiezcoins/sprache/texts';
import { useDesktop, usePageGutter } from '../theme/layout';
import { color, groundStyle, space, themed } from '../theme/tokens';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KATER_AVATAR, KaterCard, Notice } from './Content';
import { DesktopDock } from './DesktopAside';
import { useColumnFrame, useDockReady } from './desktopColumns';

/** Feld eines Stickers auf der Konversation, z. B. der Glocke (KiezCoins `BellSticker`) */
export const CONVERSATION_STICKER_SIZE = 76;
const BELL_STICKER_SIZE = CONVERSATION_STICKER_SIZE;

/**
 * Nachricht der App (links, Krabbe), Nachricht des Katers (links, eigener Ton, optional mit Überschrift) oder
 * Antwort der Person zum Antippen (rechts)
 */
export type ConversationItem =
  | { app: string; inline?: { words: string; onPress: () => void } }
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
  sticker,
  bottom,
}: {
  items: ConversationItem[];
  onClose: () => void;
  position?: 'bottom' | 'top' | 'cover';
  closable?: boolean;
  /** Sticker, der oben rechts auf die Konversation geklebt ist, z. B. die Glocke der Einladung zu Benachrichtigungen */
  sticker?: ReactNode;
  /**
   * Abstand unten am Handy: In KiezCoins über der Leiste (`src/components/FloatingConversation.tsx`), im Kalender über
   * dem Knopf unten. Ohne Angabe der Rand des Geräts.
   */
  bottom?: number;
}) {
  const insets = useSafeAreaInsets();
  const { desktop } = useDesktop();
  const column = useColumnFrame();
  const docked = useDockReady();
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
          <Notice message={item.app} avatarSlot={slot} inline={item.inline} />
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
  if (sticker) {
    nodes.push(
      <View key="sticker" style={[styles.sticker, desktop && (docked ? styles.stickerDock : styles.stickerDesk)]} pointerEvents="box-none">
        {sticker}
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
  // Inhalt (Maria, 2026-12-20: „seltsames Layout“), dann lag sie unten rechts über dem Inhalt der rechten Spalte (Maria,
  // 2026-12-21: „orientiert sich scheinbar nicht am Layout“). Jetzt steht sie in der unteren Zelle der rechten Spalte
  // (`DesktopDock`): Die Spalte ist waagerecht geteilt, die Zelle gibt es nur mit Konversation, sie wächst höchstens auf
  // die halbe Höhe und angeklickt auf 80 % (DesktopNav, `DOCK_MAX`). Das gilt auf jeder Seite, auch ohne Inhalt rechts.
  if (desktop && docked) {
    return (
      <DesktopDock>
        <View style={sticker ? styles.dockSticker : undefined}>{nodes}</View>
      </DesktopDock>
    );
  }
  // Ohne rechte Spalte (unter 1200 px): rechts unten in der Inhaltsspalte, nie über zwei Bereiche der Seite (Maria,
  // 2026-12-21 zu „Chats & Freund:innen“: „Wieso über zwei Sektionen hinweg?!“)
  const side =
    desktop && column
      ? (() => {
          const right = column.left + column.width - gutter + space[16];
          const width = Math.min(column.width - 2 * gutter + 2 * space[16], KATER_AVATAR + space[8] + CONVERSATION_MAX + 2 * space[16]);
          return { left: right - width, width, right: 'auto' as const };
        })()
      : null;
  const place = side
    ? [side, position === 'top' ? { top: space[24] } : { bottom: space[24] }]
    : position === 'top'
      ? { top: insets.top + space[8] }
      : { bottom: bottom ?? insets.bottom + space[12] };
  return (
    <View style={[styles.wrap, place]} pointerEvents="box-none">
      <View style={[styles.panel, side && styles.panelDesk]}>{nodes}</View>
    </View>
  );
}

/** Breite des Textes der Konversation in der Inhaltsspalte (unter 1200 px), damit lange Wörter nicht mehrfach trennen */
const CONVERSATION_MAX = 320;

/** So weit greift der Sticker über die obere Linie der ersten Nachricht (die Zacken füllen sein Feld nicht ganz) */
const STICKER_OVERLAP = 22;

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
  // Rechts auf die Ecke der ersten Nachricht geklebt, wie die Sticker auf den Karten von kiezcoins.de: Die Zacken
  // greifen über die Linie, bleiben aber im Innenabstand der Blase, damit er keinen Text verdeckt.
  sticker: { position: 'absolute', top: space[12] + STICKER_OVERLAP - BELL_STICKER_SIZE, right: space[4] },
  // Im Dock am Desktop braucht der Sticker oben Platz, sonst schneidet ihn die Zelle ab
  dockSticker: { paddingTop: BELL_STICKER_SIZE - STICKER_OVERLAP },
  stickerDock: { top: 0, right: -space[8] },
  // Am Desktop ohne eigene Fläche (`panelDesk`, ohne Innenabstand oben): ganz über der ersten Nachricht
  stickerDesk: { top: STICKER_OVERLAP - BELL_STICKER_SIZE, right: -space[8] },
  change: { marginTop: CHAT_GAP_CHANGE },
  same: { marginTop: CHAT_GAP_SAME },
}));
