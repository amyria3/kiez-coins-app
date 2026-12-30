import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@kiezcoins/sprache/texts';
import { useReduceMotion } from '../lib/reduceMotion';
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
  | { reply: string; onPress: () => void; sent?: boolean; toggle?: boolean }
  /** Eingabe der Person rechts, z. B. ein Ort (Kalender, Startpunkt der Wegzeit, 2026-12-30) */
  | { field: ReactNode };

const fromUs = (item: ConversationItem) => !('reply' in item) && !('field' in item);

/**
 * Die Konversation fällt wie eine Treppe in sich zusammen, langsam los und immer schneller (Maria, 2026-12-29: „Sie soll
 * wirklich runterfallen“, „als Treppe, wie so eine Art Implosion … fängt etwas langsamer an und wird immer schneller“):
 * Die erste Blase fällt in FOLD_FIRST_MS, jede weitere in FOLD_FASTER der Zeit der vorigen. Die nächste startet, wenn
 * die vorige drei Viertel ihres Falls hinter sich hat.
 */
const FOLD_FIRST_MS = 440;
const FOLD_FASTER = 0.72;
const FOLD_OVERLAP = 0.75;
const foldMs = (k: number) => Math.round(FOLD_FIRST_MS * FOLD_FASTER ** k);
/** Mit „Bewegung reduzieren“: so lange blendet die ganze Konversation aus */
const FADE_MS = 320;
/** Bis die letzte Nachricht der App erschienen ist: Pause nach der eigenen Antwort und Aufleuchten (`Content`) */
const LAST_MESSAGE_IN = 700 + 660;
/** Lesezeit der letzten Nachricht: mindestens so lange, sonst je Zeichen (etwa 1000 Zeichen in der Minute) */
const READ_MIN = 2500;
const READ_PER_CHAR = 60;

/** Wie lange die letzte Nachricht stehen bleibt, bevor eine beendete Konversation von selbst zuklappt */
function readingTime(items: ConversationItem[]): number {
  const last = items[items.length - 1];
  const text = !last ? '' : 'app' in last ? last.app : 'kater' in last ? last.kater : 'reply' in last ? last.reply : '';
  return LAST_MESSAGE_IN + Math.max(READ_MIN, text.length * READ_PER_CHAR);
}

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
 * - Schließen faltet die Konversation von oben zusammen (`FoldAway`): Die oberste Blase fällt hinter die darunter und
 *   verschwindet, dann die nächste und so weiter, und erst danach meldet das Bauteil `onClose` (Maria, 2026-12-29:
 *   „automatisch und animiert schließen, stufenweiser Kollaps“, „Die obere Nachricht fällt hinter die darunterliegende
 *   und verschwindet, danach die, danach die etc.“). Mit „Bewegung reduzieren“ blendet die ganze Konversation in einem
 *   Zug aus, ohne dass etwas rückt.
 * - `done`: Die Konversation ist zu Ende und nichts ist mehr offen, z. B. nach „Erfolgreich eingeschaltet!“. Dann
 *   schließt sie von selbst, sobald die letzte Nachricht erschienen ist und Zeit zum Lesen hatte. Solange die Person die
 *   Konversation berührt oder mit der Maus darüber steht, wartet sie. Läuft ein Vorleseprogramm, schließt sie nicht von
 *   selbst (es liest sonst ins Leere). „Konversation schließen“ bleibt stehen, damit niemand warten muss.
 */
export function FloatingConversation({
  items,
  onClose,
  position = 'bottom',
  closable = true,
  sticker,
  bottom,
  done = false,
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
  /** Nichts mehr offen: nach der Lesezeit von selbst schließen */
  done?: boolean;
}) {
  const reduceMotion = useReduceMotion();
  // Zahl der schon zugeklappten Blasen, `null` solange nicht geschlossen wird
  const [collapsed, setCollapsed] = useState<number | null>(null);
  const fade = useRef(new Animated.Value(1)).current;
  const total = items.length + (closable ? 1 : 0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const close = useCallback(() => setCollapsed((n) => n ?? 0), []);
  useEffect(() => {
    if (collapsed === null) return;
    if (reduceMotion) {
      const run = Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: false });
      run.start(({ finished }) => finished && closeRef.current());
      return () => run.stop();
    }
    // Die nächste Blase klappt zu, nach der letzten wartet das Bauteil, bis ihr Platz zugegangen ist
    const timer = setTimeout(
      () => (collapsed < total ? setCollapsed(collapsed + 1) : closeRef.current()),
      collapsed === 0 ? 0 : collapsed < total ? foldMs(collapsed - 1) * FOLD_OVERLAP : foldMs(total - 1),
    );
    return () => clearTimeout(timer);
  }, [collapsed, total, reduceMotion, fade]);

  // Von selbst schließen: erst nach der Lesezeit, nicht während die Person dran ist, nie mit Vorleseprogramm
  const [held, setHeld] = useState(false);
  const read = readingTime(items);
  useEffect(() => {
    if (!done || held || collapsed !== null) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Im Browser antwortet react-native-web hier immer mit „ja“, erkennen lässt sich ein Vorleseprogramm dort nicht
    (Platform.OS === 'web' ? Promise.resolve(false) : AccessibilityInfo.isScreenReaderEnabled())
      .catch(() => false)
      .then((reader) => {
        if (alive && !reader) timer = setTimeout(close, read);
      });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [done, held, collapsed, read, close]);
  const hold = done
    ? {
        onTouchStart: () => setHeld(true),
        onTouchEnd: () => setHeld(false),
        onTouchCancel: () => setHeld(false),
        onPointerEnter: () => setHeld(true),
        onPointerLeave: () => setHeld(false),
      }
    : {};
  // Höhen der Blasen, damit jede genau hinter die nächste fällt
  const [heights, setHeights] = useState<Record<number, number>>({});
  const measure = (i: number) => (height: number) => setHeights((all) => (all[i] === height ? all : { ...all, [i]: height }));
  const closing = collapsed !== null;
  const shown = (i: number) => reduceMotion || collapsed === null || i >= collapsed;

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
      <FoldAway key={i} gone={!shown(i)} duration={foldMs(i)} drop={heights[i + 1]} onHeight={measure(i)}>
        <View style={gap}>
          {'app' in item ? (
            <Notice message={item.app} avatarSlot={slot} inline={item.inline} />
          ) : 'kater' in item ? (
            <KaterCard floating title={item.title}>
              {item.kater}
            </KaterCard>
          ) : 'field' in item ? (
            item.field
          ) : (
            <ChatReply label={item.reply} sent={!!item.sent} onPress={item.onPress} toggle={item.toggle} />
          )}
        </View>
      </FoldAway>,
    );
  });
  const last = items[items.length - 1];
  const open = last && (('reply' in last && !last.sent) || 'field' in last);
  if (closable) {
    nodes.push(
      <FoldAway key="schliessen" gone={!shown(items.length)} duration={foldMs(items.length)} onHeight={measure(items.length)}>
        <View style={open ? styles.same : styles.change}>
          <ChatReply label={t('Konversation schließen')} sent={false} onPress={close} />
        </View>
      </FoldAway>,
    );
  }
  if (sticker) {
    nodes.push(
      <View key="sticker" style={[styles.sticker, desktop && (docked ? styles.stickerDock : styles.stickerDesk)]} pointerEvents="box-none">
        {/* Klebt an der ersten Blase und geht mit ihr */}
        <FoldAway gone={!shown(0)} duration={foldMs(0)}>
          {sticker}
        </FoldAway>
      </View>,
    );
  }
  // Während des Schließens nimmt die Konversation kein Tippen mehr an; mit „Bewegung reduzieren“ blendet sie als Ganzes aus
  const live = { pointerEvents: closing ? ('none' as const) : ('box-none' as const), ...hold };
  if (position === 'cover') {
    // Die ganze Fläche fängt das Tippen ab, damit darunter nichts angetippt wird
    return (
      <Animated.View style={[styles.cover, { paddingTop: insets.top + space[8], opacity: fade }]} {...live} pointerEvents={closing ? 'none' : 'auto'}>
        <View style={styles.panel}>{nodes}</View>
      </Animated.View>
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
        <Animated.View style={[sticker ? styles.dockSticker : null, { opacity: fade }]} {...live}>
          {nodes}
        </Animated.View>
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
    <Animated.View style={[styles.wrap, place, { opacity: fade }]} {...live}>
      <View style={[styles.panel, side && styles.panelDesk]}>{nodes}</View>
    </Animated.View>
  );
}

/**
 * Eine Blase fällt hinter die nächste: Sie fällt nach unten, bis ihre Unterkante auf der Unterkante der nächsten liegt,
 * behält dabei ihre Größe (Maria, 2026-12-29: „nicht die Größe ändern und schneller fallen“) und blendet erst ganz am Ende
 * aus, wenn sie schon dahinter liegt. Ihr Platz geht in derselben Zeit zu; sie hängt unten an ihrem Platz, damit sie nicht abgeschnitten wird. Hinter
 * der nächsten liegt sie, weil später Gezeichnetes oben liegt.
 */
function FoldAway({
  gone,
  duration,
  drop,
  onHeight,
  children,
}: {
  gone: boolean;
  /** Dauer des Falls, je weiter unten, desto kürzer (`foldMs`) */
  duration: number;
  /** Höhe der Blase darunter: So weit fällt sie, bis ihre Unterkante auf deren Unterkante liegt. Ohne die eigene Höhe */
  drop?: number;
  onHeight?: (height: number) => void;
  children: ReactNode;
}) {
  const value = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState<number | null>(null);
  const [mounted, setMounted] = useState(true);
  useEffect(() => {
    if (!gone) return;
    const run = Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: false });
    run.start(({ finished }) => finished && setMounted(false));
    return () => run.stop();
  }, [gone, value, duration]);
  if (!mounted) return null;
  const h = height ?? 0;
  // Fallen wie mit Schwerkraft: langsam los, dann schneller; der Platz geht im selben Takt zu
  const fall = value.interpolate({ inputRange: [0, 1], outputRange: [0, 1], easing: Easing.in(Easing.quad) });
  return (
    <Animated.View style={[styles.fold, gone && height !== null && { height: fall.interpolate({ inputRange: [0, 1], outputRange: [h, 0] }) }]}>
      <Animated.View
        onLayout={
          gone
            ? undefined
            : (e) => {
                setHeight(e.nativeEvent.layout.height);
                onHeight?.(e.nativeEvent.layout.height);
              }
        }
        style={{
          // Sichtbar, bis sie hinter der nächsten liegt; erst ganz am Ende blendet sie aus (Maria, 2026-12-29: „später ausblenden“)
          opacity: value.interpolate({ inputRange: [0, 0.92, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [0, drop ?? h] }) },
          ],
        }}
      >
        {children}
      </Animated.View>
    </Animated.View>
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
  // Die fallende Blase hängt unten an ihrem schrumpfenden Platz und ragt nach oben heraus, statt abgeschnitten zu werden
  fold: { justifyContent: 'flex-end' },
  change: { marginTop: CHAT_GAP_CHANGE },
  same: { marginTop: CHAT_GAP_SAME },
}));
