import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useFrontSpace } from '@kiezcoins/ui/theme/signal';
import { themed, color, markerShape, navBar, radius, size, space, stroke, text, withAlpha } from '@kiezcoins/ui/theme/tokens';

import { Icon, type IconName } from '@kiezcoins/ui/components/icons/Icon';
import { FancyFill } from '@kiezcoins/ui/components/FancyFill';
import { Text } from '@kiezcoins/ui/components/T';
import { UnreadBadge } from '@kiezcoins/ui/components/UnreadBadge';
import { useKeyboardHeight } from '@kiezcoins/ui/components/Keyboard';
import { t } from '@kiezcoins/sprache/texts';
import { useFriendRequests, useUnreadLive, useUnreadMessages } from '../data/chat';
import { useStore } from '../data/store';
import { useQuickAccess, type QuickAccess } from '../data/features';

import { countButton } from '../data/remote';
import { appLook } from '@kiezcoins/ui/theme/look';
import { useRoutineEnabled } from '../data/routine';
import { usePageLeave } from '../lib/pageSlide';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { useDesktopNavState } from './DesktopNav';
import { feedHref, groupFeedHref } from '../lib/feedLink';
import { labeledAt, navRoom, type NavChip, type NavLevel } from '../lib/navRoom';

/** `menu`: Dein Konto, dort ist der Burger markiert (Daria, 2026-11-11) */
export type TabKey = 'feed' | 'reise' | 'chat' | 'menu';

type TabBarProps = {
  active: TabKey;
  onFeedPress: () => void;
  /** Menü: Dein Konto und Einstellungen */
  onMenuPress: () => void;
  /** Fashionable Look: Kamera in der Leiste. Ohne: Feed öffnet das Erstellen. */
  onCreatePress?: () => void;
  /** Fashionable Look: Gruppen und Freund:innen. Ohne: Feed öffnet den Reiter „Gruppen“. */
  onGroupsPress?: () => void;
  /** Fashionable Look: Reiter „Gruppen“ im Feed ist offen */
  groupsActive?: boolean;
  /** Kiez-Look: Die Routine ist im Feed offen, dann ist der Kalender aktiv statt des Herzens */
  routineActive?: boolean;
  /** Kiez-Look: Kalender im Feed öffnet die Routine dort. Ohne: Der Feed öffnet mit der Routine. */
  onRoutinePress?: () => void;
  /** Routine: „Neue Erinnerung“ ist auf der Seite ganz zu sehen, dann fehlt das Plus (Daria, 2026-11-23) */
  hidePlus?: boolean;
};

/**
 * Schwebende Tab-Leiste (Upgrade „Nachtschicht“): Doppelherz = Feed (Daria, 26.10.2026), Sprechblase = Chats,
 * Burger = Menü (Konto). Die Krone für „Was Du so machst“ ist raus, das Logo oben im Feed führt dorthin (UX-Audit, 27.10.2026). Der ausgewählte Tab zeigt Icon und Namen auf einer zarten Tönung seiner Farbe (Daria, 2026-11-27).
 * Challenge erstellen sitzt als CameraButton oben rechts und in der Leiste zwischen Kalender und Feed; im Feed liegt
 * sie als volle Pille auf der Feed-Pille, wie das Plus auf der Kalender-Pille (Daria, 2026-11-27). Beide Knöpfe zählen mit (`button_presses`), damit sich zeigt, welcher häufiger genutzt wird.
 */
export function TabBar(props: TabBarProps) {
  // Desktop-Fassung ab 900 px (Daria, 2026-11-28): Statt der Leiste unten zeigt die Seitenleiste links ihren Stand
  const { desktop } = useDesktop();
  useDesktopNavState({ routineActive: false, ...props }, desktop);
  if (desktop) return null;
  return <MobileTabBar {...props} />;
}

/**
 * Eine Leiste für alle Looks (2026-11-30): Aufbau, Abstände und Bewegung sind gleich, wie der Look das Gewählte und
 * die Hauptaktion ausbildet, steht in `navBar` (tokens.ts).
 * - Gewählt: Fläche hinter dem Icon (`bubble`), Markerstrich unter der Gruppe (`marker`, Klartext, Daria, 2026-11-29:
 *   „Can yellow mark go under the plus and same with feed and kamera?“) oder gleitende Tönung mit Namen (`tint`, Mono,
 *   Daria, 2026-11-27).
 * - Hauptaktion: im Feed die Kamera auf der Feed-Gruppe, in der Routine das Plus neben dem Kalender (Quick Button,
 *   Daria, 2026-11-23). Beide haben dieselbe Form (Daria, 2026-11-30: „Plus Button im Kalender hätte dieselbe Klasse
 *   bekommen müssen wie Kamera im Feed“). Die anderen Knöpfe werden dafür etwas kleiner und rutschen zusammen.
 */
type MobileProps = Omit<TabBarProps, 'active'> & {
  /** `none`: Seite außerhalb der Reiter, z. B. Schaufenster oder Visitenkarte (PageTabBar) */
  active: TabKey | 'none';
  /** Die Seite ist das Ziel des Schnellzugriffs: Dann ist sein Platz gewählt */
  here?: QuickAccess;
};

function MobileTabBar({ active, onFeedPress, onMenuPress, onCreatePress, routineActive = false, onRoutinePress, hidePlus = false, here }: MobileProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { mode, currentUserId, groups } = useStore();
  const routineOn = useRoutineEnabled();
  const feedOn = active === 'feed' && !routineActive;
  const chatOn = active === 'chat';
  const menuOn = active === 'menu';
  // Wechsel wie zwischen den Reitern im Feed: Seite gleitet hinaus, die neue kommt von ihrer Seite der Leiste (lib/pageSlide)
  const leave = usePageLeave();
  const awayFromFeed = active !== 'feed';
  // In „Me & Myself“ erstellt die Kamera einen privaten Post: Pille gelb statt lila (Daria, 2026-11-15)
  const cameraFill = useFrontSpace() === 'me' ? color.accent.private : color.nav.create;
  const unread = useUnreadMessages();
  const requests = useFriendRequests();
  useUnreadLive(currentUserId, mode === 'live');

  const plusOn = routineOn && routineActive && !hidePlus;
  // Schnellzugriff (Daria, 01.12.2026): sechster Platz, dafür rücken die Knöpfe zusammen wie neben Plus und Kamera
  // Eine Gruppe nur, solange es sie gibt und Du dabei bist (Daria, 01.12.2026)
  const chosen = useQuickAccess();
  const quickGroup = chosen?.kind === 'group' ? groups.find((g) => g.id === chosen.id) : undefined;
  const quick = chosen?.kind === 'group' && !quickGroup ? null : chosen;
  const quickOn = !!quick && !!here && quick.kind === here.kind && quick.id === here.id;
  // Volle Breite, Namen wie „Feed“ oder „Menü“ nur, wenn der Platz reicht (Daria, 01.12.2026 und 02.12.2026: „Volle
  // Breite, wenn Platz dann mit Beschriftung“). Gemessen, nicht nach fester Breite, in Stufen (lib/navRoom.ts): Namen
  // an allen Icons, nur am gewählten, keine. Der Rest verteilt sich auf die Abstände.
  // Reicht der Platz auch ohne Namen nicht, wird gespart, nur so viel wie fehlt (Daria, 02.12.2026: „Hier wäre ja
  // noch Platz, Kamera ist viel zu gedrängt“, „nicht auf jedem Handy genug Platz“): erst wird die Hauptaktion (Plus
  // oder Kamera) schmaler, bis sie so breit wie hoch ist. Fehlt dann noch Platz, wird die ganze Leiste eng (`tight`):
  // Knöpfe 44 breit (Mindestgröße zum Tippen), engere Abstände.
  const compactBase = plusOn || (navBar.compactWithCamera && feedOn) || !!quick;
  const restW = compactBase ? ITEM_W_SMALL : ITEM_W;
  const named: NamedTab[] = [
    ...(routineOn ? [{ key: 'calendar', name: t('Routine'), base: size.icon, selected: routineActive, can: !plusOn }] : []),
    { key: 'feed', name: t('Feed'), base: size.icon, selected: feedOn, can: true },
    { key: 'chat', name: t('Chats & Freund:innen'), base: navBar.icon.message, selected: chatOn, can: true },
    ...(quick ? [{ key: 'quick', name: quickName(quick), base: size.icon, selected: quickOn, can: true }] : []),
    { key: 'menu', name: t('Menü'), base: navBar.icon.burger, selected: menuOn, can: true },
  ];
  // Robustes Layout (Daria, 03.12.2026: „nur die Nav braucht ein robustes Layout, das auf iOS funktioniert“): Die
  // Reihe füllt die Leiste, Flexbox verteilt den freien Platz gleichmäßig zwischen die Plätze (`space-between`). Sie
  // kann so nicht mehr über die Leiste hinauslaufen. Gemessen werden nur noch die Namen (unsichtbare Abbilder). Die
  // Breite ohne Namen (`plain`) wird aus den festen Maßen gerechnet statt aus der gezeichneten Reihe zurückgerechnet;
  // diese Rückrechnung fiel auf iOS anders aus als im Browser, die Reihe ragte über die Leiste (Kalender und Menü am
  // Rand, Kamera über dem Herz). Plätze: Kalender samt Plus, Kamera und Herz (im Feed eine Gruppe, außer `bubble`),
  // Chat, Schnellzugriff, Menü.
  const plusGrouped = routineActive && navBar.selection !== 'bubble';
  const cameraGrouped = feedOn && navBar.selection !== 'bubble';
  const mainFull = navBar.main.width;
  const slots: number[] = [];
  if (routineOn) slots.push(restW + (plusOn ? (plusGrouped ? navBar.groupGap + navBar.main.plusGap : BAR_GAP) + mainFull : 0));
  if (cameraGrouped) slots.push(mainFull + navBar.groupGap + restW);
  else slots.push(feedOn ? mainFull : restW, restW);
  slots.push(restW);
  if (quick) slots.push(restW);
  slots.push(restW);
  const gaps = slots.length - 1;
  const plain = Math.ceil(slots.reduce((a, b) => a + b, 0) + gaps * BAR_GAP + 2 * space[6] + 2 * stroke.ultraThin);
  const room = useNavRoom(named, restW, gaps, plain);
  const { over, level } = room;
  const fits = over === undefined;
  const mainShown = plusOn || feedOn;
  const mainSave = mainShown ? navBar.main.width - ITEM_H : 0;
  const tight = over !== undefined && over > mainSave;
  const mainW = tight ? ITEM_H : over !== undefined && mainShown ? navBar.main.width - over : navBar.main.width;
  const compact = compactBase || tight;
  const barGap = tight ? TIGHT_GAP : BAR_GAP;
  const open = useRef(new Animated.Value(compact ? 1 : 0)).current;
  const plusOpen = useRef(new Animated.Value(plusOn ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(open, { toValue: compact ? 1 : 0, ...NAV_SWAP_SPRING, useNativeDriver: false }).start();
  }, [compact, open]);
  useEffect(() => {
    Animated.spring(plusOpen, { toValue: plusOn ? 1 : 0, ...NAV_SWAP_SPRING, useNativeDriver: false }).start();
  }, [plusOn, plusOpen]);
  const itemW = open.interpolate({ inputRange: [0, 1], outputRange: [ITEM_W, tight ? ITEM_W_TIGHT : ITEM_W_SMALL] });
  const itemH = open.interpolate({ inputRange: [0, 1], outputRange: [ITEM_H, ITEM_H_SMALL] });
  const iconScale = open.interpolate({ inputRange: [0, 1], outputRange: [1, navBar.icon.compact] });
  // Gewählter Tab: Icon nur eine Stufe kleiner
  const selectedScale = open.interpolate({ inputRange: [0, 1], outputRange: [1, ICON_SMALL] });
  // Tönung: so hoch wie die kleinen Knöpfe, die Hauptaktion steht oben und unten über
  const tintInset = open.interpolate({ inputRange: [0, 1], outputRange: [0, (ITEM_H - ITEM_H_SMALL) / 2] });
  const plusW = plusOpen.interpolate({ inputRange: [0, 1], outputRange: [0, mainW] });
  const plusScale = plusOpen.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  // Das Plus steht in der gewählten Gruppe oder, zu, als leerer Platz in der Leiste. Ohne Plus fällt der Abstand vor
  // ihm weg, sonst springt die Leiste beim Auftauchen um diesen Abstand.
  const plusInGroup = routineActive && navBar.selection !== 'bubble';
  const plusGap = plusOpen.interpolate({
    inputRange: [0, 1],
    outputRange: [-(plusInGroup ? navBar.groupGap : barGap), plusInGroup && !tight ? navBar.main.plusGap : 0],
  });
  // Marker unter Kalender und Plus endet in der Mitte des Plus und wächst mit ihm
  const plusUnder = plusOpen.interpolate({ inputRange: [0, 1], outputRange: [0, mainW / 2] });
  const keyboard = useKeyboardHeight();
  // Bei offener Tastatur weg (Daria, 2026-11-17: Suche im Feed, die Leiste schwebte mitten im Bild)
  if (keyboard > 0) return null;

  /** Gewählte Gruppe: `role` färbt Tönung und Namen, `tone` den Marker, `under` rückt den Marker unter die Hauptaktion */
  const group = (on: boolean, role: string, children: ReactNode, tone?: string, under?: number | Animated.AnimatedInterpolation<number>, end = false) => {
    if (!on || navBar.selection === 'bubble') return <>{children}</>;
    if (navBar.selection === 'tint') return <SelectedGroup role={role} inset={tintInset}>{children}</SelectedGroup>;
    return (
      <View style={styles.markGroup}>
        <Animated.View
          style={[styles.groupMarker, tone ? { backgroundColor: tone } : null, under ? (end ? { right: under } : { left: under }) : null]}
          pointerEvents="none"
        />
        {children}
      </View>
    );
  };
  /** Tab der Leiste. Gewählt mit Namen (`tint`) so breit wie Icon und Name, sonst in einem festen Platz. */
  const tab = ({
    key,
    icon,
    base,
    role,
    selected,
    name,
    labeled = true,
    ...a11y
  }: {
    key: string;
    icon: IconName;
    base: number;
    role: string;
    selected: boolean;
    name?: string;
    labeled?: boolean;
    accessibilityRole: 'tab' | 'button';
    accessibilityLabel: string;
    onPress: () => void;
    badge?: boolean;
    /** Zahl ungelesener Nachrichten im Zeichen; 0 mit `badge`: nur der Punkt (z. B. Freundschaftsanfrage) */
    badgeCount?: number;
  }) => {
    const symbol = <Icon name={icon} size={navSize(base, selected)} color={selected ? role : color.nav.icon} />;
    // Punkt für Ungelesenes oben rechts am Icon
    const glyph =
      a11y.badge !== undefined ? (
        <View>
          {symbol}
          {a11y.badge ? <UnreadBadge count={a11y.badgeCount ?? 0} ring={color.nav.bar} style={styles.badgeAt} /> : null}
        </View>
      ) : (
        symbol
      );
    // Name auf dieser Stufe der Raumregel; `labeled` = false: dieser Knopf trägt gerade nie einen Namen
    const withName = !!name && fits && labeledAt(level, { selected, can: labeled });
    const pressable = (
      <Pressable
        key={key}
        accessibilityRole={a11y.accessibilityRole}
        accessibilityLabel={a11y.accessibilityLabel}
        accessibilityState={a11y.accessibilityRole === 'tab' ? { selected } : undefined}
        onPress={a11y.onPress}
        style={({ pressed }) => [
          styles.item,
          withName && styles.itemLabeled,
          selected && navBar.selection === 'bubble' && styles.itemActive,
          pressed && styles.pressed,
        ]}
      >
        {withName ? <Animated.View style={{ transform: [{ scale: selectedScale }] }}>{glyph}</Animated.View> : glyph}
        {withName ? <Text style={[styles.label, { color: selected ? role : color.nav.icon }]}>{name}</Text> : null}
      </Pressable>
    );
    if (withName) return pressable;
    return (
      <Animated.View key={key} style={{ width: itemW, height: itemH }}>
        <Animated.View style={[styles.fill, { transform: [{ scale: selected ? selectedScale : iconScale }] }]}>{pressable}</Animated.View>
      </Animated.View>
    );
  };
  /** Hauptaktion: volle Pille in der Farbe `fill`, in Mono im Verlauf */
  const mainStyle = (fill: string) => [
    styles.item,
    navBar.main.fancy ? [styles.mainRaised, { width: mainW }] : { backgroundColor: fill },
    navBar.main.overhang ? { marginVertical: -navBar.main.overhang } : null,
  ];
  const fancy = navBar.main.fancy ? <View style={styles.fancy} pointerEvents="none"><FancyFill /></View> : null;

  const calendar = tab({
    key: 'calendar',
    icon: 'calendar',
    base: size.icon,
    role: color.nav.calendar,
    selected: routineActive,
    name: t('Routine'),
    // Mit Plus daneben ohne Namen
    labeled: !plusOn,
    accessibilityRole: 'tab',
    accessibilityLabel: t('Routine'),
    onPress: () => {
      if (routineActive) return;
      if (onRoutinePress) onRoutinePress();
      else leave(-1, () => router.dismissTo(feedHref({ reiter: 'routine' })));
    },
  });
  // Quick Button: neue Erinnerung für heute (Daria, 2026-11-23)
  const plus = (
    <Animated.View
      key="plus"
      style={{ width: plusW, height: ITEM_H, marginLeft: plusGap, opacity: plusOpen, transform: [{ scale: plusScale }] }}
      pointerEvents={plusOn ? 'auto' : 'none'}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Neue Erinnerung')}
        accessibilityElementsHidden={!plusOn}
        importantForAccessibility={plusOn ? 'auto' : 'no-hide-descendants'}
        onPress={() => {
          countButton('plus-leiste', appLook.look);
          router.push('/routine/new');
        }}
        style={({ pressed }) => [mainStyle(color.nav.plus ?? color.nav.calendar), pressed && styles.pressed]}
      >
        {fancy}
        {/* Eigene Ebene, sonst liegt der Verlauf (absolut) über dem Icon */}
        <View><Icon name="plus" size={PLUS_ICON} color={color.nav.onCreate} /></View>
      </Pressable>
    </Animated.View>
  );
  const createPress = () => {
    countButton('kamera-leiste', appLook.look);
    (onCreatePress ?? (() => router.dismissTo(feedHref({ erstellen: '1' }))))();
  };
  // Kamera auch in der Leiste (Daria, 30.10.2026): im Feed Hauptaktion, sonst schlicht wie die Nachbarn
  const camera = feedOn ? (
    <View key="camera" style={{ width: mainW, height: ITEM_H }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Challenge erstellen')}
        onPress={createPress}
        style={({ pressed }) => [mainStyle(cameraFill), pressed && styles.pressed]}
      >
        {fancy}
        <View><Icon name="camera" size={mainW < CAMERA_ROOM ? PLUS_ICON : CAMERA_ICON_FEED} color={color.nav.onCreate} /></View>
      </Pressable>
    </View>
  ) : (
    tab({ key: 'camera', icon: 'camera', base: navBar.icon.camera, role: color.nav.icon, selected: false, accessibilityRole: 'button', accessibilityLabel: t('Challenge erstellen'), onPress: createPress })
  );
  const feed = tab({
    key: 'feed',
    icon: 'feed',
    base: size.icon,
    role: color.nav.feed,
    selected: feedOn,
    name: t('Feed'),
    accessibilityRole: 'tab',
    accessibilityLabel: t('Feed'),
    onPress: () => (awayFromFeed ? leave(-1, onFeedPress) : onFeedPress()),
  });
  // Chat und Freund:innen (Daria, 22.10.2026)
  const chat = tab({
    key: 'chat',
    icon: 'message',
    base: navBar.icon.message,
    role: color.nav.chat,
    selected: chatOn,
    name: t('Chats & Freund:innen'),
    badge: !!(unread || requests),
    badgeCount: unread,
    accessibilityRole: 'tab',
    accessibilityLabel: unread ? t('Chats, {n} ungelesen', { n: unread }) : requests ? t('Chats, neue Freundschaftsanfrage') : t('Chats & Freund:innen'),
    // Vom Konto aus liegt der Chat links, sonst rechts (Daria, 2026-11-17)
    onPress: () => {
      if (chatOn) return;
      if (menuOn) leave(-1, () => router.dismissTo('/chat'));
      else leave(1, () => router.push('/chat'));
    },
  });
  const menu = tab({
    key: 'menu',
    icon: 'burger',
    base: navBar.icon.burger,
    role: color.nav.menu,
    selected: menuOn,
    name: t('Menü'),
    accessibilityRole: 'tab',
    accessibilityLabel: t('Menü'),
    onPress: () => !menuOn && leave(1, onMenuPress),
  });

  const quickTab = quick
    ? tab({
        key: 'quick',
        icon: quick.kind === 'showcase' ? 'village' : quick.kind === 'group' ? 'behausung' : 'business-card',
        base: size.icon,
        role: color.nav.menu,
        selected: quickOn,
        name: quickName(quick),
        accessibilityRole: quickOn ? 'tab' : 'button',
        accessibilityLabel: quickLabel(quick, groups),
        onPress: () => {
          if (quickOn) return;
          countButton(`schnellzugriff-${quick.kind}`, appLook.look);
          // Gruppe: in den Feed wie das Herz, ohne zweiten Feed im Verlauf; der Feed übernimmt den Ort aus der Adresse
          if (quickGroup) {
            const go = () => router.dismissTo(groupFeedHref(quickGroup, groups));
            if (awayFromFeed) leave(-1, go);
            else go();
          } else router.push(quickTarget(quick));
        },
      })
    : null;

  return (
    <View style={[styles.wrap, { bottom: tabBarBottom(insets.bottom) }]} pointerEvents="box-none" onLayout={room.onWrapLayout}>
      <View style={[styles.bar, tight && styles.barTight]} onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
        <View style={[styles.row, { gap: barGap }]} accessibilityRole="tablist">
        {/* Kalender ganz links öffnet die Routine (Daria, 2026-11-12). Nur, wenn die Routine eingeschaltet ist. */}
        {/* Kalender und Plus bilden einen Platz, damit das verteilte Leerzeichen nicht um das zugeklappte Plus fällt */}
        {routineOn ? (plusGrouped ? group(routineActive, color.nav.calendar, <>{calendar}{plus}</>, undefined, plusUnder, true) : <View style={[styles.pair, { gap: barGap }]}>{calendar}{plus}</View>) : null}
        {/* Kamera rechts neben dem Kalender, das Herz (Feed) danach (Daria, 2026-11-12) */}
        {group(feedOn, color.nav.feed, <>{camera}{feed}</>, color.nav.markerFeed, feedOn ? mainW / 2 : 0)}
        {group(chatOn, color.nav.chat, chat, color.nav.markerChat)}
        {quickTab ? group(quickOn, color.nav.menu, quickTab) : null}
        {group(menuOn, color.nav.menu, menu)}
        </View>
      </View>
      {/* Unsichtbar: jeder Knopf mit Namen, so breit, wie er mit Namen wäre. Daraus rechnet die Raumregel. */}
      {named.map((n) => (
        <View key={n.key} style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={room.onChipLayout(n)}>
          <View style={[styles.item, styles.itemLabeled]}>
            <Icon name="feed" size={navSize(n.base, n.selected)} color="transparent" />
            <Text style={styles.label}>{n.name}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Kurzer Name des Schnellzugriffs, wenn er gewählt ist und der Platz reicht */
const quickName = (q: QuickAccess) => (q.kind === 'showcase' ? t('Schaufenster') : q.kind === 'group' ? t('Gruppe') : t('Visitenkarte'));

/**
 * Untere Leiste auf Seiten außerhalb der Reiter (Daria, 01.12.2026: „Schnellmenu nicht komplett ausblenden pls“):
 * Schaufenster, Digitale Visitenkarte, eigene Karte. Kein Reiter ist gewählt, außer die Seite ist das Ziel des
 * Schnellzugriffs. Nur am Handy; am Desktop zeigt die Seitenleiste den Stand über die Adresse.
 */
export function PageTabBar({ here }: { here?: QuickAccess }) {
  const { desktop } = useDesktop();
  const router = useRouter();
  if (desktop) return null;
  return (
    <MobileTabBar
      active="none"
      here={here}
      onFeedPress={() => router.dismissTo(feedHref({ reiter: 'standard' }))}
      onMenuPress={() => router.push('/account')}
    />
  );
}

/** Ziel und Name des Schnellzugriffs (ohne Gruppe, die führt in ihren Feed) */
const quickTarget = (q: QuickAccess) =>
  q.kind === 'showcase'
    ? { pathname: '/schaufenster/[id]' as const, params: { id: q.id } }
    : q.kind === 'card'
      ? { pathname: '/schaufenster/[id]/visitenkarte' as const, params: { id: q.id } }
      : { pathname: '/schaufenster/[id]/meine-karte' as const, params: { id: q.id } };
export const quickLabel = (q: QuickAccess, groups: readonly { id: string; name: string }[] = []) => {
  if (q.kind === 'group') return t('Gruppe {name}', { name: groups.find((g) => g.id === q.id)?.name ?? '' });
  return q.kind === 'showcase' ? t('Dein Schaufenster') : q.kind === 'card' ? t('Digitale Visitenkarte') : t('Deine Visitenkarte');
};

/** Knopf der Leiste, der einen Namen tragen kann */
type NamedTab = { key: string; name: string; base: number; selected: boolean; can: boolean };

/**
 * Gemessenes über Aufbauten und Seiten hinweg (2026-12-02): Jede Seite hat ihre eigene Leiste. Ohne Gedächtnis
 * zeigte jede neue Seite die Leiste erst ohne Namen und dann mit.
 */
const chipCache = new Map<string, number>();
let roomCache = 0;
const chipKey = (n: NamedTab) => `${appLook.look}|${n.key}|${n.selected}|${n.name}`;

/**
 * Raumregel der Leiste (lib/navRoom.ts): Stufe der Namen und ob gespart werden muss. `plain` ist die Breite ohne Namen,
 * aus festen Maßen gerechnet. Die Knöpfe mit Namen misst je ein unsichtbares Abbild. Platz ist die Breite des
 * Bildschirms ohne die Ränder von 16 px. Den freien Rest verteilt Flexbox (`space-between` in `styles.row`).
 */
function useNavRoom(named: NamedTab[], restW: number, gaps: number, plain: number) {
  const [, rerender] = useState(0);
  const bump = () => rerender((n) => n + 1);
  const widths = named.map((n) => chipCache.get(chipKey(n)));
  const chips: NavChip[] = named.map((n, i) => ({ selected: n.selected, can: n.can, delta: (widths[i] ?? restW) - restW }));
  const ready = roomCache > 0 && widths.every((w) => w !== undefined);
  const result = ready ? navRoom(plain, roomCache, chips, gaps) : { level: 'none' as NavLevel, spread: 0, over: undefined };
  const onWrapLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width - 2 * space[16]);
    if (w > 0 && w !== roomCache) {
      roomCache = w;
      bump();
    }
  };
  const onChipLayout = (n: NamedTab) => (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    const k = chipKey(n);
    if (chipCache.get(k) === w) return;
    chipCache.set(k, w);
    bump();
  };
  return { ...result, onWrapLayout, onChipLayout };
}

/** Kamera oben rechts: bleibt beim Scrollen stehen und erstellt eine Challenge. */
/** `inline`: im Fluss statt oben rechts angeheftet, z. B. in der Vorschau der Tour */
export function CameraButton({ onPress, inline = false }: { onPress: () => void; inline?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Challenge erstellen')}
      onPress={() => {
        if (!inline) countButton('kamera-oben', appLook.look);
        onPress();
      }}
      hitSlop={4}
      style={({ pressed }) => [styles.camera, inline ? styles.cameraInline : { top: insets.top + space[8] }, pressed && styles.pressed]}
    >
      <Icon name="camera" size={24} color={color.bg.screen} />
    </Pressable>
  );
}

/** Abstand zwischen den Knöpfen der Leiste */
const BAR_GAP = space[6];
/** Nur im Feed größer, in der lila Pille (Daria, 2026-11-13) */
const CAMERA_ICON_FEED = 30;
/** Schmaler als das, und die Kamera in der Pille wird so groß wie das Plus, sonst stößt sie an den Rand */
const CAMERA_ROOM = 60;
/** Knöpfe der Leiste; mit Hauptaktion (Kamera im Feed, Plus in der Routine) etwas kleiner (Daria, 2026-11-23 und 2026-11-27) */
const ITEM_W = 56;
const ITEM_H = 48;
const ITEM_W_SMALL = 46;
/** Enge Leiste auf schmalen Handys: Knöpfe in Mindestgröße zum Tippen, Abstand dazwischen (Daria, 02.12.2026) */
const ITEM_W_TIGHT = 44;
const TIGHT_GAP = space[2];
const ITEM_H_SMALL = 42;
const ICON_SMALL = 0.88;
/** Feder für das Plus; „Neue Erinnerung“ in der Routine blendet mit derselben Feder um (Daria, 2026-11-23) */
export const NAV_SWAP_SPRING = { friction: 7, tension: 70 };
/** Wo die Tab-Pille zuletzt lag (auf dem Bildschirm), damit die nächste von dort herübergleitet */
let lastTint: { x: number; w: number } | null = null;
function rememberTint(next: { x: number; w: number }) {
  const from = lastTint;
  lastTint = next;
  return from;
}

/**
 * Tönung des ausgewählten Tabs (Daria, 2026-11-27). Beim Wechsel gleitet sie vom vorigen Tab herüber und passt die
 * Breite an, mit derselben Feder wie Plus und Kamera (Daria, 2026-11-28: „Die Animationen der Schaltung zwischen
 * einzelnen Icons anpassen“, „prüfen und konsistent gestalten“). Auch über einen Seitenwechsel, die Lage ist gemerkt.
 * Die Tönung liegt in der Gruppe und folgt so jeder Bewegung der Leiste; nur der Versatz zum alten Ort federt aus.
 */
function SelectedGroup({ role, inset, children }: { role: string; inset: Animated.AnimatedInterpolation<number>; children: ReactNode }) {
  const node = useRef<View>(null);
  const dx = useRef(new Animated.Value(0)).current;
  const dw = useRef(new Animated.Value(0)).current;
  const started = useRef(false);
  // Gibt es eine alte Lage, bleibt die Tönung unsichtbar, bis sie dort steht. Die Lage kommt erst nach dem ersten Bild
  // (`measureInWindow`); vorher stand die Tönung ein Bild lang am Ziel und sprang dann zurück (LineageOS, 20.12.2026).
  const shown = useRef(new Animated.Value(lastTint ? 0 : 1)).current;
  const remember = () => node.current?.measureInWindow((x, _y, w) => w > 0 && rememberTint({ x, w }));
  const onLayout = () => {
    node.current?.measureInWindow((x, _y, w) => {
      if (!w) return shown.setValue(1);
      if (started.current) return rememberTint({ x, w });
      started.current = true;
      const from = rememberTint({ x, w });
      if (!from || (Math.abs(from.x - x) < 1 && Math.abs(from.w - w) < 1)) return shown.setValue(1);
      dx.setValue(from.x - x);
      dw.setValue(from.w - w);
      shown.setValue(1);
      Animated.parallel([
        Animated.spring(dx, { toValue: 0, ...NAV_SWAP_SPRING, useNativeDriver: false }),
        Animated.spring(dw, { toValue: 0, ...NAV_SWAP_SPRING, useNativeDriver: false }),
      ]).start(remember);
    });
  };
  // Die Leiste ordnet sich nach einem Wechsel noch um (Knöpfe werden kleiner): danach die Lage noch einmal merken
  useEffect(() => {
    const timer = setTimeout(remember, 900);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View ref={node} style={styles.group} onLayout={onLayout}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.tint,
          {
            top: inset,
            bottom: inset,
            left: dx,
            right: Animated.multiply(Animated.add(dx, dw), -1),
            opacity: shown,
            backgroundColor: color.nav.selectedGradient ? undefined : (color.nav.selectedFill ?? withAlpha(role, 0.16)),
          },
          color.nav.selectedGradient ? styles.tintClip : null,
          color.nav.selectedLine ? { borderWidth: stroke.primary, borderColor: color.nav.selectedLine } : null,
        ]}
      >
        {color.nav.selectedGradient ? <TintGradient colors={color.nav.selectedGradient} /> : null}
      </Animated.View>
      {children}
    </View>
  );
}
const PLUS_ICON = 26;
/** Icon der Leiste: nicht gewählt kleiner als gewählt, Maße je Look in `navBar.icon` */
const navSize = (full: number, selected: boolean) => Math.round(full * (selected ? navBar.icon.selected : navBar.icon.idle) * 10) / 10;

/** Platz unter Listen, damit die schwebende Leiste nichts verdeckt. */
export const TAB_BAR_SPACE = 96;

/**
 * Gemessene Breite der unteren Leiste (2026-12-02, Daria: Knopf und Menü „gleich hoch und gleich breit“): Ein Knopf
 * direkt über der Leiste (`dock` im Fan) nimmt diese Breite. 0, solange keine Leiste steht.
 */
let barWidth = 0;
const barListeners = new Set<() => void>();
const setBarWidth = (w: number) => {
  const next = Math.round(w);
  if (next === barWidth) return;
  barWidth = next;
  barListeners.forEach((l) => l());
};
const subscribeBar = (l: () => void) => {
  barListeners.add(l);
  return () => barListeners.delete(l);
};
export const useTabBarWidth = () => useSyncExternalStore(subscribeBar, () => barWidth, () => 0);

/** Abstand der Leiste vom unteren Rand und ihre Höhe (Knopf 48 + Innenabstand), für Knöpfe direkt darüber */
export const tabBarBottom = (insetBottom: number) => Math.max(insetBottom, space[16]);
export const TAB_BAR_HEIGHT = 48 + 2 * space[6] + 2;

/** Breite der Kamera oben rechts; feed.tsx rückt die Pille um so viel ein */
export const CAMERA_W = 76;

const styles = themed(() => StyleSheet.create({
  // Am Handy volle Breite mit 16 Rand (Daria, 2026-12-02)
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: space[16] },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[6],
    borderRadius: radius.full,
    // Aubergine statt Grau (Daria, 2026-11-12)
    backgroundColor: color.nav.bar,
    borderWidth: stroke.ultraThin,
    borderColor: color.line.hairline,
  },
  barTight: { paddingHorizontal: space[4] },
  // Knöpfe in einer Reihe, mittig in der Leiste; Abstand aus der Raumregel
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexGrow: 1, flexShrink: 0 },
  pair: { flexDirection: 'row', alignItems: 'center' },
  // Unsichtbares Abbild eines Knopfs mit Namen
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0, flexDirection: 'row' },
  // Wachsen und Schrumpfen einzeln statt `flex: 1`: Auf iOS (Fabric) setzte sich die Abkürzung gegen `itemLabeled`
  // durch, der gewählte Knopf mit Namen fiel auf die Breite seiner Polsterung zusammen und die Messung der Namen
  // lieferte zu kleine Breiten (iPhone, 03.12.2026: Menü am Rand, Marker schmal, kein Name).
  item: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { flex: 1 },
  // Gewählt als Marker: Gruppe aus Tab und Hauptaktion
  markGroup: { flexDirection: 'row', alignItems: 'center', gap: navBar.groupGap },
  // Klartext: Marker unter der ganzen Gruppe, Ecken ohne Schräge wie beim einzelnen Eintrag
  groupMarker: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: color.nav.bubble, ...markerShape, transform: undefined },
  // Gewählt als Fläche hinter dem Icon (Kiez dunkel, Daria, 2026-11-12)
  itemActive: { backgroundColor: color.nav.bubble },
  // Gewählt mit Namen: so breit wie Icon und Name (Mono, Daria, 2026-11-27)
  itemLabeled: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', flexDirection: 'row', height: ITEM_H, paddingStart: space[8], paddingEnd: space[12], gap: space[6] },
  label: text.bodyStrong,
  // Ausgewählter Tab samt Hauptaktion: die Tönung liegt dahinter, die Hauptaktion obenauf
  group: { flexDirection: 'row', alignItems: 'center', height: ITEM_H },
  // Gleitende Tönung (Mono)
  tint: { position: 'absolute', left: 0, right: 0, borderRadius: radius.full },
  tintClip: { overflow: 'hidden' },
  // Mono: Hauptaktion im Verlauf für Aufmerksamkeit (FancyFill.tsx)
  fancy: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.full, overflow: 'hidden' },
  // Hauptaktion im Verlauf mit leichtem Schatten, damit sie sichtbar auf der Tönung liegt (Mono, Daria, 2026-11-27)
  mainRaised: {
    shadowColor: color.overlay.medium,
    shadowOpacity: 1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  camera: {
    position: 'absolute',
    right: space[16],
    // Querformat in Höhe und Form der Pille daneben (Daria, 22.10.2026): 4 + 40 + 4
    width: CAMERA_W,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraInline: { position: 'relative', right: 0 },
  pressed: { opacity: 0.7 },
  off: { opacity: 0.55 },
  // Dein Bild in der Leiste: aktiv mit dunklem Ring
  me: { borderRadius: 999, padding: 1.5, borderWidth: 1.5, borderColor: 'transparent' },
  meActive: { borderColor: color.text.primary },
  // Zeichen für Ungelesenes oben rechts am Icon, es wächst nach rechts (UnreadBadge)
  badgeAt: { top: -6, left: '55%' },
}));

/**
 * Verlauf unter dem ausgewählten Tab (Mono, Daria, 2026-11-28). Gezeichnet mit gemessenen Zahlen statt „100%“
 * (2026-12-07): Auf iOS zeichnet react-native-svg eine Fläche mit Prozentmaßen nicht neu, wenn die Tönung beim
 * Wechsel wächst. Der Verlauf blieb so schmal wie zu Beginn und endete mitten im Knopf.
 */
function TintGradient({ colors }: { colors: readonly [string, string] }) {
  const id = `tab${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((b) => (Math.abs(b.w - width) < 0.5 && Math.abs(b.h - height) < 0.5 ? b : { w: width, h: height }));
  };
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {box.w > 0 && box.h > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0.2" x2="1" y2="0.8">
              <Stop offset="0" stopColor={colors[0]} />
              <Stop offset="1" stopColor={colors[1]} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={box.w} height={box.h} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}
