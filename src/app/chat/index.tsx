import { useCallback, useEffect, useState } from 'react';
import { Alert, Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/T';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, AuthorRow } from '../../components/AuthorRow';
import { Segments } from '../../components/Segments';
import { Button } from '../../components/Button';
import { Explanation, Notice } from '../../components/Content';
import { TAB_BAR_SPACE, TabBar } from '../../components/TabBar';
import { ChatThreadView } from '../../components/ChatThreadView';
import { KaterRing } from '../../components/icons/KaterRing';
import { KaterTalk } from '../../components/KaterTalk';
import { ROW_TWO, useDesktopContentWidth } from '../../components/DesktopNav';
import { pageHeadDeskTop } from '../../components/Screen';
import { useDesktop, usePageGutter, DESKTOP_COLUMN_AIR, FEED_INSET } from '../../theme/layout';
import { loadConversations, subscribeMessages, type ChatMessage, type Conversation } from '../../data/chat';
import { formatRelative } from '../../data/format';
import { KATER_CHAT_ID, lineLabel, useKaterChat, useKaterOffline } from '../../data/katerKi';
import { useFeature } from '../../data/unlock';
import { acceptFriend, errorDetail, errorText, removeFriend, type FriendLists } from '../../data/remote';
import { useStore } from '../../data/store';
import type { User } from '../../data/types';
import { themed, color, font, radius, space, text, groundStyle } from '../../theme/tokens';
import { t } from '../../data/texts';
import { PageSlideProvider, usePageSlide } from '../../lib/pageSlide';
import { useLook } from '../../theme/look';
import { feedHref } from '../../lib/feedLink';
import { hoverTone } from '../../components/HoverFill';
import { IconButton } from '../../components/IconButton';
import { UnreadBadge } from '../../components/UnreadBadge';

/**
 * Route `chat` (Tab „Chats“, Sprechblase in der Tab-Leiste): Freundschaftsanfragen oben, darunter alle
 * Freund:innen mit der letzten Nachricht, neueste zuerst. Nachrichten verschwinden nach einem Monat.
 */
/** Vorschau der letzten Nachricht: ein geschickter Post ohne Notiz heißt „Post geschickt“ (2026-11-29) */
const previewOf = (m: ChatMessage) =>
  m.body || (m.challengeId ? t('Post geschickt') : m.attachment ? (m.attachment.type.startsWith('image/') ? t('Bild') : t('Datei')) : '');

/** Desktop: Breite der Seite und der Liste links */
const CHAT_DESKTOP_WIDTH = 1040;
const CHAT_LIST_WIDTH = 380;
/** Eingeklappt (Maria Arkadieff, 2026-12-23: „collapse this, so that I only see the icons“): nur die Profilbilder, 52
 *  breit mit 24 Luft zu beiden Seiten */
const AVATAR = 52;
const CHAT_RAIL_AIR = 24;
const CHAT_RAIL_WIDTH = AVATAR + 2 * CHAT_RAIL_AIR;
/** Eingeklappt bleibt eingeklappt, solange die App offen ist */
let railMemory = false;
/** Höhe eines Bilds in der eingeklappten Liste samt Rand (4) und Abstand zum nächsten (8) */
const RAIL_ITEM = AVATAR + 2 * space[4];
const RAIL_STEP = RAIL_ITEM + space[8];
/**
 * Desktop: Der Titel steht in Zeile 2 des Rasters auf derselben Höhe und im selben Rang wie auf jeder anderen Seite
 * (`ROW_TWO` + `pageHeadDeskTop`, Rang `pageTitleLong` wie lange Titel im PageHead). Die Zeile 1 auf Höhe des Logos gehört Pfeil und Schaltern,
 * nie dem Titel (Maria, 21.12.2026: „Seit wann setzen wir H2 auf dieselbe Stufe wie das Logo“). Der Kopf des
 * Gesprächs rechts steht mittig auf derselben Titelzeile (`ChatThreadView`, `embedded`).
 */
const chatDesktopTop = () => ROW_TWO + pageHeadDeskTop(text.pageTitleLong);

/** Zuletzt geladene Liste: Beim Wechsel von `/chat` auf `/chat/<id>` am Desktop steht sie gleich wieder da */
let lastData: { userId: string; data: { conversations: Conversation[]; lists: FriendLists } } | undefined;

/**
 * Route `chat`. Am Desktop zeigt dieselbe Seite auch `chat/[id]`: Liste links, gewählter Verlauf rechts, und die Adresse
 * sagt, welcher (Daria, 01.12.2026). `chosenId` kommt dann aus der Adresse.
 */
export default function Chats({ chosenId }: { chosenId?: string }) {
  useLook();
  const gutter = usePageGutter();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode, users, currentUserId } = useStore();
  const live = mode === 'live';
  // undefined: lädt, null: Datenbank-Update fehlt
  const [data, setDataState] = useState<{ conversations: Conversation[]; lists: FriendLists } | null | undefined>(() =>
    lastData && lastData.userId === (currentUserId || 'ich') ? lastData.data : undefined,
  );
  const setData = useCallback(
    (next: { conversations: Conversation[]; lists: FriendLists } | null) => {
      if (next) lastData = { userId: currentUserId || 'ich', data: next };
      setDataState(next);
    },
    [currentUserId],
  );
  // Grund, wenn das Laden scheitert. Nur fehlende Tabellen heißen „Update fehlt“ (Daria, 30.10.2026).
  const [loadError, setLoadError] = useState<{ missing: boolean; detail: string } | null>(null);

  const refresh = useCallback(async () => {
    if (live && !currentUserId) return;
    // Demo ohne Anmeldung: zwei Beispielpersonen als Freund:innen
    const demoFriends = users.filter((u) => u.id !== currentUserId && !u.group).slice(0, 2);
    try {
      setData(await loadConversations(currentUserId || 'ich', live, demoFriends));
      setLoadError(null);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      setLoadError({ missing: code === '42P01' || code === 'PGRST205', detail: errorDetail(error) });
      setData(null);
    }
  }, [currentUserId, live, users, setData]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  // Zurück aus einer Unterhaltung: gelesen und neueste Nachricht aktualisieren
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  // Neue Nachricht: Liste neu sortieren
  useEffect(() => {
    if (!live || !currentUserId) return;
    return subscribeMessages(currentUserId, () => refresh(), 'liste');
  }, [live, currentUserId, refresh]);

  const answer = async (user: User, accept: boolean) => {
    if (!data) return;
    const before = data;
    setData({
      conversations: accept ? [{ friend: user, unread: 0 }, ...data.conversations] : data.conversations,
      lists: { ...data.lists, incoming: data.lists.incoming.filter((u) => u.id !== user.id) },
    });
    if (!live) return;
    try {
      if (accept) await acceptFriend(currentUserId, user.id);
      else await removeFriend(currentUserId, user.id);
    } catch (error) {
      setData(before);
      Alert.alert('Nicht geklappt', errorText(error));
    }
  };

  // Feed in der Leiste: zum Standard-Reiter, nicht in die Routine, in der man vorher war (Daria, 2026-11-17: Bug
  // „Nachrichten, dann Feed öffnet Kalender“)
  const toFeed = () => router.dismissTo(feedHref({ reiter: 'standard' }));
  // Wischen wie zwischen den Reitern: rechts zum letzten Reiter im Feed, links zum Konto (lib/pageSlide)
  const slide = usePageSlide({
    prev: () => router.dismissTo(feedHref({ reiter: 'letzter' })),
    next: () => router.push('/account'),
  });
  /**
   * Switch „Chats | Freund:innen“ (Maria, 21.12.2026: „hätte ich hier gern eine Switch von Chats und Deine Freunde“).
   * Die Freundesliste kommt aus derselben Quelle wie „Kontakte“ (`loadFriends`, über `loadConversations`); verwaltet
   * wird sie weiter dort. Anfragen bleiben unter „Chats“, wo sie bisher standen.
   */
  const [tab, setTab] = useState<'chats' | 'friends'>('chats');
  // Desktop (Daria, 2026-11-28): Liste links, der gewählte Verlauf rechts daneben, ohne Seitenwechsel
  const { twoPane: desktop } = useDesktop();
  const [railState, setRail] = useState(railMemory);
  const rail = desktop && railState;
  const [railHover, setRailHover] = useState<{ index: number; name: string } | null>(null);
  const [railScroll, setRailScroll] = useState(0);
  const hoverAt = (index: number, name: string) => (on: boolean) =>
    setRailHover((h) => (on ? { index, name } : h?.index === index ? null : h));
  const toggleRail = () => {
    railMemory = !railState;
    setRail(railMemory);
  };
  useDesktopContentWidth(desktop ? CHAT_DESKTOP_WIDTH : undefined);
  // Gewählte Unterhaltung steht in der Adresse, `/chat/<id>`, am Desktop wie am Handy (Daria, 01.12.2026). Am Desktop
  // ersetzt ein Wechsel die Adresse, ohne neuen Schritt im Verlauf; ohne Wahl steht die neueste da.
  const navigation = useNavigation();
  const katerChosen = desktop && chosenId === KATER_CHAT_ID;
  const katerOffline = useKaterOffline();
  const shown = desktop && !katerChosen ? (data?.conversations.find((c) => c.friend.id === chosenId) ?? data?.conversations[0]) : undefined;
  const open = (friend: User) => {
    if (!desktop) router.push({ pathname: '/chat/[id]', params: { id: friend.id, name: friend.name } });
    else if (chosenId) navigation.setParams({ id: friend.id, name: undefined } as never);
    else router.replace({ pathname: '/chat/[id]', params: { id: friend.id } });
  };
  // Der Kater: am Handy seine Seite `cat`, am Desktop rechts neben der Liste wie jede Unterhaltung
  const openKater = () => {
    if (!desktop) router.push('/cat');
    else if (chosenId) navigation.setParams({ id: KATER_CHAT_ID, name: undefined } as never);
    else router.replace({ pathname: '/chat/[id]', params: { id: KATER_CHAT_ID } });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }, desktop && styles.panes]}>
      {rail ? (
        <View style={[styles.rail, { paddingTop: chatDesktopTop() }]}>
          <IconButton icon="chevron-right" accessibilityLabel={t('Chatliste ausklappen')} onPress={toggleRail} style={styles.railToggle} />
          {/* Name beim Drüberfahren rechts neben dem Bild, außerhalb der Rolle, damit er nicht abgeschnitten wird */}
          {railHover ? (
            <View style={[styles.railName, { top: chatDesktopTop() + railHover.index * RAIL_STEP - railScroll + RAIL_ITEM / 2 - 14 }]} pointerEvents="none">
              <Text noTranslate style={styles.railNameText} numberOfLines={1}>
                {railHover.name}
              </Text>
            </View>
          ) : null}
          <ScrollView onScroll={(e) => setRailScroll(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={styles.railList}>
            <RailItem onHover={hoverAt(0, 'Cat The Käptn')} label={t('Chat mit {name}', { name: 'Cat The Käptn' })} chosen={katerChosen} onPress={openKater}>
              <KaterRing size={AVATAR} offline={katerOffline} />
            </RailItem>
            {data?.conversations.map(({ friend, unread }, i) => (
              <RailItem
                key={friend.id}
                onHover={hoverAt(i + 1, friend.name)}
                label={unread ? t('Chat mit {name}, {n} ungelesen', { name: friend.name, n: unread }) : t('Chat mit {name}', { name: friend.name })}
                chosen={shown?.friend.id === friend.id}
                onPress={() => open(friend)}
              >
                <Avatar user={friend} diameter={AVATAR} />
                {unread ? <UnreadBadge count={unread} ring={color.bg.screen} style={styles.railBadge} /> : null}
              </RailItem>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <Animated.View style={[styles.slide, slide.style, desktop && styles.listPane, rail && styles.hidden]} {...(desktop ? null : slide.panHandlers)}>
      {/* Desktop: Die Liste hält zur Linie rechts dieselbe Luft wie links zur Seitenleiste (48, Mitte bis zu beiden
          Trennlinien), sonst klebte sie an der Linie und lief optisch ins Gespräch hinein (Maria, 21.12.2026: „im Chat
          so überhaupt nicht klar was wo anfängt“) */}
      <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingBottom: insets.bottom + TAB_BAR_SPACE }, desktop && { paddingRight: gutter + DESKTOP_COLUMN_AIR, paddingTop: chatDesktopTop() }]}>
        {/* Seitentitel wie der Eintrag in Seitenleiste und Nav (Maria, 21.12.2026, „Chats & Friends“) */}
        <Text style={[styles.title, desktop && styles.titleDesk]} accessibilityRole="header">
          Chats & Freund:innen
        </Text>
        <Segments
          tabs={[
            { key: 'chats', label: 'Chats' },
            { key: 'friends', label: 'Freund:innen' },
          ]}
          selectedKey={tab}
          onChange={setTab}
          accent
        />

        {data === null ? (
          <Notice
            message={
              loadError && !loadError.missing
                ? `${t('Chats nicht geladen.')} (${loadError.detail})`
                : t('Chats sind noch nicht freigeschaltet. Die Datenbank braucht dafür ein Update.')
            }
          />
        ) : null}

        {tab === 'chats' ? (
          <>
        {data?.lists.incoming.length ? (
          <View style={styles.section}>
            <Text style={styles.label}>Freundschaftsanfragen</Text>
            {data.lists.incoming.map((user) => (
              <View key={user.id} style={styles.request}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Profil von {name}', { name: user.name })}
                  onPress={() => router.push({ pathname: '/user/[id]', params: { id: user.id } })}
                  style={styles.requestWho}
                >
                  <Avatar user={user} diameter={40} />
                  <Text noTranslate style={styles.name} numberOfLines={1}>
                    {user.name}
                  </Text>
                </Pressable>
                <View style={styles.requestButtons}>
                  <Button label="Annehmen" onPress={() => answer(user, true)} style={styles.flex} />
                  <Button label="Ablehnen" variant="secondary" onPress={() => answer(user, false)} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* Der Kater als erste Zeile, wie eine Unterhaltung mit einer Freund:in (Maria Arkadieff, 2026-12-23) */}
        <KaterRow onPress={openKater} chosen={katerChosen} desktop={desktop} />

        {data && data.conversations.length === 0 ? (
          <Explanation
            question="Wie finde ich Freund:innen?"
            answer="Öffne das Profil einer Person aus Deinem Kiez und frage sie als Freund:in an. Danach könnt Ihr Euch hier schreiben."
          />
        ) : null}

        {data?.conversations.map(({ friend, last, unread }) => (
          <Pressable
            key={friend.id}
            accessibilityRole="button"
            accessibilityLabel={
              unread
                ? t('Chat mit {name}, {n} ungelesen', { name: friend.name, n: unread })
                : t('Chat mit {name}', { name: friend.name })
            }
            onPress={() => open(friend)}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.row,
              desktop && styles.rowDesktop,
              desktop && hovered && styles.rowHover,
              shown?.friend.id === friend.id && styles.rowChosen,
              pressed && styles.pressed,
            ]}
          >
            <Avatar user={friend} diameter={52} />
            <View style={styles.flex}>
              <View style={styles.rowTop}>
                <Text noTranslate style={[styles.name, unread ? styles.bold : null]} numberOfLines={1}>
                  {friend.name}
                </Text>
                {last ? <Text style={styles.time}>{formatRelative(last.createdAt)}</Text> : null}
              </View>
              <Text style={[styles.preview, unread ? styles.previewUnread : null]} numberOfLines={1}>
                {last ? (last.senderId === currentUserId ? t('Du: {body}', { body: previewOf(last) }) : previewOf(last)) : t('Schreibe die erste Nachricht')}
              </Text>
            </View>
            {unread ? <View style={styles.badge}><Text style={styles.badgeText}>{unread}</Text></View> : null}
          </Pressable>
        ))}

        {data && data.conversations.length ? (
          <Text style={[styles.hint, desktop && styles.hintStart]}>Nachrichten verschwinden nach einem Monat.</Text>
        ) : null}
          </>
        ) : null}
        {tab === 'friends' && data ? (
          data.lists.friends.length ? (
            <View style={styles.friends}>
              {data.lists.friends.map((user) => (
                <AuthorRow key={user.id} user={user} location={user.location} onPress={() => router.push({ pathname: '/user/[id]', params: { id: user.id } })} />
              ))}
            </View>
          ) : (
            <Text style={[styles.hint, desktop && styles.hintStart]}>Noch niemand. Lade Menschen unter „Kontakte verwalten“ ein.</Text>
          )
        ) : null}

        {/* Zur Seite „Kontakte“ (Daria, 2026-11-17) */}
        {/* Am Desktop an der Kante der Liste wie jeder Ghost-Knopf in einer Spalte, um die halbe Polsterung nach links gerückt */}
        <Button label="Kontakte verwalten" variant="ghost" onPress={() => router.push('/account/friends')} style={desktop && styles.ghostLine} />
      </ScrollView>
      {/* Einklappen in Zeile 1 des Rasters, auf Höhe des Logos, wo Pfeile und Schalter stehen (nie am Titel) */}
      {desktop ? (
        <IconButton icon="chevron-left" accessibilityLabel={t('Chatliste einklappen')} onPress={toggleRail} style={[styles.toggle, { right: gutter + DESKTOP_COLUMN_AIR - space[12] }]} />
      ) : null}
      </Animated.View>
      {desktop ? (
        // Links 48 bis zur Linie wie jede Spalte (der Verlauf bringt 16 mit). Rechts derselbe Rand wie bei jeder Seite: Der Verlauf bringt 16 mit, es fehlen bis zum Seitenrand noch 8. Sonst
        // steht rechts weniger Luft als links (Daria, 2026-11-30: „Again Layout“, einzeln nachgemessen)
        <View style={[styles.threadPane, { marginRight: Math.max(0, gutter - FEED_INSET), paddingLeft: gutter + DESKTOP_COLUMN_AIR - FEED_INSET }]}>
          {katerChosen ? (
            <KaterTalk embedded />
          ) : shown ? (
            <ChatThreadView key={shown.friend.id} id={shown.friend.id} name={shown.friend.name} embedded onRead={refresh} />
          ) : (
            <View style={styles.threadEmpty}>
              <Text style={styles.preview}>{data ? 'Hier steht der Verlauf, sobald Du mit jemandem schreibst.' : ''}</Text>
            </View>
          )}
        </View>
      ) : null}
      <PageSlideProvider value={slide.leave}>
        <TabBar active="chat" onFeedPress={toFeed} onMenuPress={() => router.push('/account')} />
      </PageSlideProvider>
    </View>
  );
}

/** Ein Profilbild in der eingeklappten Liste, gewählt mit derselben Fläche wie die gewählte Zeile */
function RailItem({ label, chosen, onPress, onHover, children }: { label: string; chosen: boolean; onPress: () => void; onHover: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onHoverIn={() => onHover(true)}
      onHoverOut={() => onHover(false)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.railItem, hovered && styles.rowHover, chosen && styles.rowChosen, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

/**
 * Zeile des Katers ganz oben in „Chats“ (Maria Arkadieff, 2026-12-23: das Gespräch mit dem Kater „in die Chats
 * bringen“). Gebaut wie die Zeile einer Unterhaltung: runder Kater 52 statt Profilbild, Name, Zeit und letzte Nachricht
 * aus dem Gespräch der Seite `cat`. Er steht immer oben, denn sein Verlauf liegt nur im Speicher der App und wäre nach
 * jedem Neustart sonst ganz unten. Der Kater schreibt nicht von sich aus, darum nie eine Zahl für Ungelesenes.
 */
function KaterRow({ onPress, chosen, desktop }: { onPress: () => void; chosen: boolean; desktop: boolean }) {
  const { lines, lastAt, unavailable } = useKaterChat('gespraech');
  const talking = useFeature('kater_ki') && !unavailable;
  const offline = useKaterOffline() && talking;
  const last = lines[lines.length - 1];
  // Eigene Nachricht wie bei Freund:innen mit „Du:“; was die App mit einer Marke schickt, heißt wie der Knopf
  const label = last ? lineLabel(last.text) : '';
  const preview = last
    ? last.von === 'ich'
      ? t('Du: {body}', { body: label === last.text ? label : t(label) })
      : last.text
    : talking
      ? t('Schreibe die erste Nachricht')
      : t('Moin!');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Chat mit {name}', { name: 'Cat The Käptn' })}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        desktop && styles.rowDesktop,
        desktop && hovered && styles.rowHover,
        chosen && styles.rowChosen,
        pressed && styles.pressed,
      ]}
    >
      {/* Ohne Guthaben offline (Maria Arkadieff, 2026-12-23): blass; „Offline“ in Worten steht im Gespräch unter dem
          Namen, in der Zeile wäre neben Name und Zeit am Desktop kein Platz */}
      <KaterRing size={52} offline={offline} />
      <View style={styles.flex}>
        <View style={styles.rowTop}>
          <Text noTranslate style={styles.name} numberOfLines={1}>
            Cat The Käptn
          </Text>
          {last && lastAt ? <Text style={styles.time}>{formatRelative(new Date(lastAt).toISOString())}</Text> : null}
        </View>
        <Text style={styles.preview} numberOfLines={1}>
          {preview}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  slide: { flex: 1 },
  // Desktop: Liste links in fester Breite, Verlauf rechts
  panes: { flexDirection: 'row' },
  listPane: { flex: 0, flexBasis: CHAT_LIST_WIDTH, width: CHAT_LIST_WIDTH, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: color.line.hairline },
  threadPane: { flex: 1, minWidth: 0 },
  hidden: { display: 'none' },
  rail: { zIndex: 5, width: CHAT_RAIL_WIDTH, alignItems: 'center', borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: color.line.hairline },
  // Zeile 1 des Rasters: 28 Rand, 48 hoch (ROW_TWO in DesktopNav.tsx)
  railToggle: { position: 'absolute', top: space[24] + space[4] },
  toggle: { position: 'absolute', top: space[24] + space[4] },
  railName: {
    position: 'absolute',
    left: CHAT_RAIL_WIDTH - CHAT_RAIL_AIR + space[8],
    paddingHorizontal: space[8],
    paddingVertical: space[4],
    borderRadius: radius.sm,
    backgroundColor: color.text.primary,
    zIndex: 10,
  },
  railNameText: { ...text.caption, color: color.bg.screen },
  railList: { alignItems: 'center', gap: space[8], paddingBottom: space[24] },
  railItem: { padding: space[4], borderRadius: radius.md },
  railBadge: { top: 0, right: 0 },
  threadEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[32] },
  rowDesktop: { marginHorizontal: -space[8], paddingHorizontal: space[8], paddingVertical: space[8], borderRadius: radius.md },
  rowHover: { backgroundColor: hoverTone() },
  rowChosen: { backgroundColor: color.bg.surface },
  // Seitenrand aus `usePageGutter()`
  content: { paddingTop: space[24], gap: space[16] },
  title: { ...text.display, color: color.text.primary },
  // Rang „langer Titel“ wie im PageHead: In der Liste (308) passt „Chats & Freund:innen“ im großen Rang nicht in eine Zeile
  titleDesk: { ...text.pageTitleLong },
  section: { gap: space[12] },
  label: { ...text.caption, color: color.text.secondary },
  friends: { gap: space[16] },
  // Am Desktop an derselben Kante wie Titel und Liste
  hintStart: { textAlign: 'left' },
  ghostLine: { alignSelf: 'flex-start', marginLeft: -space[12] },
  request: { gap: space[12], padding: space[16], borderRadius: radius.md, backgroundColor: color.bg.surface },
  requestWho: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  requestButtons: { flexDirection: 'row', gap: space[8] },
  flex: { flex: 1, gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[4] },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', gap: space[8] },
  pressed: { opacity: 0.7 },
  name: { ...text.cardTitleCompact, color: color.text.primary, flexShrink: 1 },
  bold: { fontFamily: font.semiBold },
  time: { ...text.caption, color: color.text.secondary, marginLeft: 'auto' },
  preview: { ...text.body, color: color.text.secondary },
  previewUnread: { color: color.text.primary },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: space[6],
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { ...text.tag, color: color.text.onAccent },
  hint: { ...text.caption, color: color.text.secondary, textAlign: 'center' },
}));
