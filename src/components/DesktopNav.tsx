import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { themed, color, font, markerShape, radius, sideNav, size, space, stroke, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { appLook } from '@kiezcoins/ui/theme/look';
import { handShapePath } from '@kiezcoins/ui/components/handShape';
import { FancyFill } from '@kiezcoins/ui/components/FancyFill';
import { DESKTOP_CONTENT_WIDTH, DESKTOP_FLOW_WIDTH, DESKTOP_MENU_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { t } from '@kiezcoins/sprache/texts';
import { useStore } from '../data/store';
import { useFriendRequests, useUnreadLive, useUnreadMessages } from '../data/chat';
import { useRoutineEnabled } from '../data/routine';
import { countButton } from '../data/remote';
import { useModes } from '../data/features';
import { cardShowcaseOf, currentOwnShowcaseOf, useMyShowcases, useShowcaseOffered, type Showcase } from '../data/showcase';
import { Icon, LINE_SCALE, type IconName } from '@kiezcoins/ui/components/icons/Icon';
import { CrownIcon } from '@kiezcoins/ui/components/icons/Brand';
import { WORDMARK_BOTTOM, WORDMARK_LEFT, WORDMARK_LETTERS, WORDMARK_RIGHT, WORDMARK_TOP } from './icons/wordmarkLetters';
import { Text } from '@kiezcoins/ui/components/T';
import { UnreadBadge, UnreadCount } from '@kiezcoins/ui/components/UnreadBadge';
import { KaterCircle } from '@kiezcoins/ui/components/icons/KaterCircle';
import type { TabKey } from './TabBar';
import { feedHref, groupFeedHref } from '../lib/feedLink';
import { hoverTone } from '@kiezcoins/ui/components/HoverFill';
import { DESKTOP_RAIL_ITEM, DESKTOP_RAIL_WIDTH, DesktopFrame as GridFrame } from '@kiezcoins/ui/components/DesktopFrame';
import {
  GRID,
  PAGE_GUTTER_DESK,
  SIDE_AIR,
  readContentWidth,
  readPillHost,
  setPillAnchor,
  subscribeWidth,
} from '@kiezcoins/ui/components/desktopColumns';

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

/**
 * Rahmen der App: das Raster aus dem Paket (`@kiezcoins/ui/components/DesktopFrame`, Maria 2026-12-29: „Bitte alle
 * Layout-Vorlagen im Package aufbewahren.“), hier mit der Seitenleiste von KiezCoins und ihren Breiten je Adresse.
 */
export function DesktopFrame({ children }: { children: ReactNode }) {
  const { desktop } = useDesktop();
  const { currentUserId } = useStore();
  const pathname = usePathname();
  const pageWidth = useSyncExternalStore(subscribeWidth, readContentWidth, () => DESKTOP_CONTENT_WIDTH);
  // Seiten mit zentriertem Inhalt ohne eigene Breite: schmalere Mitte, mehr Luft außen (`DESKTOP_MENU_WIDTH`)
  // Abläufe ohne Seitenleiste (Onboarding) stehen in der Breite einer Knopfspalte (`DESKTOP_FLOW_WIDTH`)
  const width = pageWidth !== DESKTOP_CONTENT_WIDTH ? pageWidth : under(pathname, MENU_PATHS) ? DESKTOP_MENU_WIDTH : under(pathname, FLOW_PATHS) && !under(pathname, FLOW_STAGES) ? DESKTOP_FLOW_WIDTH : pageWidth;
  const nav = desktop && !!currentUserId && !pathname.startsWith('/onboarding');
  return (
    <GridFrame nav={nav} width={width} side={(p) => <Sidebar wide={p.wide} grow={p.grow} />}>
      {children}
    </GridFrame>
  );
}

/** Bereich der Seitenleiste zu einer Adresse: Menü für Konto und Einstellungen, sonst Chats, „Was Du so machst“ oder Feed */
const MENU_PATHS = ['/account', '/legal', '/friends', '/manage', '/texts', '/moderation'];
const ME_PATHS = ['/me', '/badge', '/badges'];
/**
 * Abläufe ohne Seitenleiste, Vorlage „Ablauf“ (`DESKTOP_FLOW_WIDTH`). Die Begrüßung ist eine Bühne (`StageColumn`) mit
 * Bild und Film, sie behält ihre Breite.
 */
const FLOW_PATHS = ['/onboarding'];
const FLOW_STAGES = ['/onboarding/welcome'];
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
      const base = readPillHost()?.getBoundingClientRect();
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

const SIDE_RAIL = DESKTOP_RAIL_WIDTH;
const ITEM = DESKTOP_RAIL_ITEM;
/**
 * Rand über dem Icon eines Eintrags der Leiste: Ohne Hover beginnt der Eintrag sichtbar erst hier. Die gezeichneten Icons
 * sind sichtbar höher als `size.icon`, gemessen 26 (Kalender) bis 28 (Herz), siehe `sideNav.iconBalance`.
 */
const ITEM_ICON_INSET = Math.round((ITEM - 26) / 2);
/** Breite des Icon-Felds: Platz für das breiteste Kiez-Icon */
const ICON_BOX = 40;
/** Längster Name in der Leiste, danach wird gekürzt */
const LABEL_MAX = 230;

/** Innenabstand der Einträge (`itemWide`, `itemHug`): Ihr Rahmen reicht so weit über Icon und Text hinaus */
const ITEM_PAD = space[8];
// Rechts in der Leiste 24 bis zur Trennlinie, plus der unsichtbare Rahmen der Einträge als optischer Ausgleich
// (Daria, 2026-12-01: „die de fakto Breite dieses Buttons … ausgleichen, indem Du dem leeren Space ganz rechts auf der
// linken Seite diese Länge zusätzlich gibst“)
const SIDE_RIGHT = GRID - PAGE_GUTTER_DESK + ITEM_PAD + SIDE_AIR;

const styles = themed(() => StyleSheet.create({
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
