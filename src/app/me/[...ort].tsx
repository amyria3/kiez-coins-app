import { isInKiez, useHere } from '../../data/nearby';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { Text } from '@kiezcoins/ui/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SectionBlock, SectionLabel } from '@kiezcoins/ui/components/Content';
import { DesktopAside } from '@kiezcoins/ui/components/DesktopAside';
import { SectionIndexAside, SectionIndexProvider, useSectionIndex } from '@kiezcoins/ui/components/SectionIndex';
import { PageHead, pageHeadDeskTop } from '@kiezcoins/ui/components/SubScreen';
import { ROW_TWO } from '@kiezcoins/ui/components/desktopColumns';
import { NudgeScrollProvider, useNudgeScroll } from '@kiezcoins/ui/components/Nudge';
import { Cat, CrownIcon } from '@kiezcoins/ui/components/icons/Brand';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Button } from '@kiezcoins/ui/components/Button';
import { Segments } from '../../components/FeedHeader';
import { GroupBar, GroupsEmpty } from '../../components/GroupBar';
import { GroupRanking } from '../../components/GroupRanking';
import { useModes, type Mode } from '../../data/features';
import { TAB_BAR_SPACE, TabBar } from '../../components/TabBar';
import { salutation } from '../../data/format';
import { Done, usePraise } from '../../components/Done';
import { BadgeOverview } from '../../components/BadgeOverview';
import { journeyEntries, journeyMood, journeyMoodText, type JourneyEntry } from '../../data/journey';
import { useStore } from '../../data/store';
import { themed, color, page, radius, size, space, text, groundStyle, shapes } from '@kiezcoins/ui/theme/tokens';
import { usePageGutter, useColumnGap, useDesktop, FEED_INSET } from '@kiezcoins/ui/theme/layout';
import { useLook, appLook } from '@kiezcoins/ui/theme/look';
import { ShipWaves } from '../../components/ShipWaves';
import { getLanguage, t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { FinanceOverview } from '../../components/FinanceOverview';
import { groupFeedHref } from '../../lib/feedLink';
import { findGroup, groupSegment, placeParts, readPlace, sameParts } from '../../lib/appPlace';

/** Was in der Karte „Du bist dran“ als Aufgabe steht. */
function taskLabel({ challenge, role }: JourneyEntry): string {
  if (role === 'author' && challenge.status === 'reported') return 'Erledigung prüfen';
  if (role === 'author' && challenge.status === 'payment_open') return 'Coins bezahlen';
  if (role === 'assignee' && challenge.status === 'paid_marked') return 'Coins bestätigen';
  return 'Erledigt melden';
}

/**
 * Route `me` (Tab „Was Du so machst“ in der Tab-Leiste, Tipp auf den Kater im Feed oder „Was Du so machst“ im Konto).
 * Upgrade „Nachtschicht“: Kater mit Sprechblase und Aufgaben „Du bist dran“. Darunter der Umschalter „Privat / Gruppe / Kiez“
 * wie im Feed (UX-Audit, Daria, 27.10.2026): Im Kiez stehen Bilanz und Verlauf, in Gruppen die Gruppenauswahl,
 * Dein Platz in der Rangliste und der Verlauf der gewählten Gruppe.
 */
export default function JourneyRoute() {
  useLook();
  return (
    // Die Abschnittsüberschriften melden sich für „Auf dieser Seite“ in der rechten Spalte an (SectionIndex.tsx)
    <SectionIndexProvider>
      <Journey />
      <JourneyAside />
    </SectionIndexProvider>
  );
}

/**
 * Rechte Spalte ab 1200 px (2026-11-29): die Abschnitte der Seite als Sprungliste, unter der Krone im Kiez-Look, in Mono
 * allein. Ohne Bild stand die Spalte in Mono leer; die Liste hat dort den meisten Nutzen, weil die Seite lang ist und
 * ihre Abschnitte mit dem Umschalter wechseln.
 */
function JourneyAside() {
  const { wideNav } = useDesktop();
  const found = useSectionIndex();
  if (!wideNav || !found) return null;
  return (
    <DesktopAside>
      <View style={page.head.illustration ? styles.asideIndex : undefined}>
        <SectionIndexAside entries={found} />
      </View>
    </DesktopAside>
  );
}

function Journey() {
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  // Abstände nach Rolle (Designprinzipien 2026-11-29): Abschnitte `block`, Kacheln `item`
  const g = useColumnGap();
  const { challenges, currentUserId, profile, groups, feedState } = useStore();
  const entries = useMemo(() => journeyEntries(challenges, currentUserId), [challenges, currentUserId]);
  const mood = journeyMood(entries);
  const tasks = entries.filter((e) => e.needsAction);
  // Kiez nur bis 5 km, Überall alles Öffentliche (Daria, 29.10.2026)
  const here = useHere();
  // Modi wie im Feed: Privat, Gruppe, Kiez, Überall, ohne eigene Wahl der Standard (Daria, 27.10.2026)
  const modes = useModes();
  // Reiter und Gruppe stehen in der Adresse, z. B. `/me/gruppen/party-party` (Daria, 01.12.2026, lib/appPlace.ts).
  // Ein Wechsel ersetzt die Adresse, ohne neuen Schritt im Verlauf.
  const { ort } = useLocalSearchParams<{ ort?: string | string[] }>();
  const navigation = useNavigation();
  const place = readPlace(ort);
  const chosenTab: Mode | undefined = place.mode;
  const tab: Mode = chosenTab && modes.isVisible(chosenTab) ? chosenTab : modes.standard;
  const journeyTabs = JOURNEY_TABS.filter((r) => modes.isVisible(r.key));
  // Kein Hinweis unter dem Umschalter (Daria, 2026-11-01)
  const group = findGroup(place.group, groups) ?? groups[0];
  const go = (mode: Mode, g?: { id: string; name: string }) =>
    navigation.setParams({ ort: placeParts({ mode, group: mode === 'groups' && g ? groupSegment(g, groups) : undefined }) } as never);
  const setTab = (mode: Mode) => go(mode, group);
  const setGroupChoice = (id: string) => go('groups', groups.find((g) => g.id === id));
  // Adresse auf den gezeigten Ort bringen: unbekannter oder verborgener Reiter, umbenannte Gruppe
  const shownParts = placeParts({ mode: tab, group: tab === 'groups' && group ? groupSegment(group, groups) : undefined });
  const groupsLoading = feedState === 'loading';
  useEffect(() => {
    if (!modes.ready || groupsLoading || sameParts(ort, shownParts)) return;
    navigation.setParams({ ort: shownParts } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownParts.join('/'), modes.ready, groupsLoading]);
  const privateEntries = entries.filter((e) => !!e.challenge.private);
  const publicEntries = entries.filter(
    (e) =>
      !e.challenge.groupId &&
      !e.challenge.private &&
      (tab !== 'kiez' || isInKiez(e.challenge, here, profile.kiez, currentUserId)),
  );
  const groupEntries = entries.filter((e) => !!group && e.challenge.groupId === group.id);
  const praise = usePraise();

  const toFeed = () => (goBack());
  // Die Seite rollt in ihrer eigenen ScrollView, nicht in Screen: Sie meldet sie selbst an, sonst scrollt ein Tipp in
  // „Auf dieser Seite“ nirgendwohin (Maria, 20.12.2026: „Mini Menu rechts kaputt (scrollt nicht)“)
  const scrollRef = useRef<ScrollView>(null);
  const nudgeScroll = useNudgeScroll(scrollRef);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NudgeScrollProvider value={nudgeScroll}>
      <ScrollView
        ref={scrollRef}
        scrollEventThrottle={32}
        onScroll={(e) => nudgeScroll.onScroll(e.nativeEvent.contentOffset.y)}
        contentContainerStyle={[styles.content, { paddingHorizontal: gutter, gap: g.block, paddingBottom: insets.bottom + TAB_BAR_SPACE }]}
      >
        {/* Kopf wie auf allen Unterseiten, frei auf dem Grund ohne Fläche (Daria, 2026-11-29: „Weird Layout“); darunter
            spricht der Kater. Tipp auf den Satz: zur Seite des Katers mit Sprüchen. */}
        {/* Desktop: Die Überschrift steht in Zeile 2 des Rasters wie auf allen Seiten (heroDesk) */}
        <View style={desktop ? styles.heroDesk : undefined}>
          <View style={styles.headBleed}>
            <PageHead motif={{ icon: 'crown', tint: color.accountCards.activity }} title={t('Was Du so machst')} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Cat The Käptn Hallo sagen')} onPress={() => router.push('/cat')}>
            <Text style={styles.saying}>{journeyMoodText(mood, salutation(profile))}</Text>
          </Pressable>
        </View>

        {/* Überschriften für die Abschnitte (Daria, 2026-11-10) */}
        {tasks.length ? (
        <SectionBlock label="Du bist dran" first>
        <View style={styles.tasks}>
        {tasks.map((entry) => (
          <Pressable
            key={entry.challenge.id}
            accessibilityRole="button"
            accessibilityLabel={t('Du bist dran: {entry}, {label}', { entry: taskLabel(entry), label: entry.label })}
            onPress={() => router.push(entry.href)}
            style={({ pressed }) => [styles.task, { padding: g.item }, pressed && styles.pressed]}
          >
            <Thumb entry={entry} size={64} />
            <View style={appLook.isKlartext ? styles.shrink : styles.flex}>
              <Text style={styles.taskTitle} numberOfLines={1}>
                {taskLabel(entry)}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {entry.label}
              </Text>
            </View>
            <Icon name="chevron-right" size={size.icon} color={color.turnCard.ink} />
          </Pressable>
        ))}
        </View>
        </SectionBlock>
        ) : null}

        {/* Erst alles, was noch zu holen ist (offene Abzeichen), dann das Geholte (Abzeichen, Bilanz):
            vorher wechselten sich beide ab (Daria, 2026-11-28: Aufbau der Seite „nicht durchdacht“). „Deine Ziele“ mit
            dem Weg der Geschenke ist gestrichen (Daria, 2026-12-02: „Das fliegt raus“). */}
        <BadgeOverview part="open" first={!tasks.length} />

        {/* Icons zwischen den Wörtern: Herz Diese Community Daumen braucht Schiffchen Dich Krone (Daria, 02.11.2026).
            In anderen Sprachen stehen die Icons vor dem übersetzten Satz, da die Wortfolge dort eine andere ist. */}
        {getLanguage() === 'de' ? (
          <View style={styles.community} accessible accessibilityLabel="Diese Community braucht Dich">
            {/* Jedes Wort und Icon einzeln: Die Zeile bricht erst um, wenn wirklich kein Platz mehr ist (Daria, 08.11.2026) */}
            <Icon name="heart" size={18} color={color.icon.large} />
            <Text noTranslate style={styles.communityText}>Diese</Text>
            <Text noTranslate style={styles.communityText}>Community</Text>
            <Icon name="thumbs-up" size={18} color={color.icon.large} />
            <Text noTranslate style={styles.communityText}>braucht</Text>
            <ShipWaves tint={color.icon.large} />
            <Text noTranslate style={styles.communityText}>Dich</Text>
            <CrownIcon height={21} />
          </View>
        ) : (
          <View style={styles.community}>
            <View style={styles.communityIcons}>
              <Icon name="heart" size={18} color={color.icon.large} />
              <Icon name="thumbs-up" size={18} color={color.icon.large} />
              <ShipWaves tint={color.icon.large} />
              <CrownIcon height={21} />
            </View>
            <Text style={[styles.communityText, styles.center]}>Diese Community braucht Dich</Text>
          </View>
        )}

        {/* Erhaltene und offene Abzeichen (Daria, 2026-11-01) */}
        <BadgeOverview part="earned" />

        <View style={styles.journeyHead}>
          {/* Nicht „Geschafft“: So heißt schon die Fotoreihe darunter */}
          <SectionLabel>Deine Bilanz</SectionLabel>
          {journeyTabs.length > 1 ? <Segments tabs={journeyTabs} selectedKey={tab} onChange={setTab} accent /> : null}
        </View>

        {/* Kein Verlauf mehr: Hier steht nur, was geschafft ist (Daria, 29.10.2026) */}
        {tab === 'private' ? (
          <Done entries={privateEntries} me={currentUserId} praise={null} onOpen={(entry) => router.push(entry.href)} />
        ) : tab === 'kiez' || tab === 'everywhere' ? (
          <Done entries={publicEntries} me={currentUserId} praise={praise} onOpen={(entry) => router.push(entry.href)} />
        ) : group ? (
          <>
            <View style={styles.bleed}>
              <GroupBar
                groups={groups}
                selectedId={group.id}
                onSelect={setGroupChoice}
                onCreate={() => router.push('/groups/new')}
              />
            </View>
            <GroupRanking group={group} />
            <Done entries={groupEntries} me={currentUserId} praise={null} onOpen={(entry) => router.push(entry.href)} />
            <Button
              label="Feed ansehen"
              variant="secondary"
              onPress={() => router.push(groupFeedHref(group, groups))}
            />
          </>
        ) : (
          <View style={styles.bleed}>
            <GroupsEmpty onCreate={() => router.push('/groups/new')} onJoin={() => router.push('/groups/join')} />
          </View>
        )}

        {/* Finanzierung ganz unten: Text, Balken, Punkte, Link für Details (Daria, 08.11.2026), ohne Karte unter eigener Überschrift (2026-11-10) */}
        <SectionBlock label="Modell KiezCoins">
          <FinanceOverview />
        </SectionBlock>
      </ScrollView>
      </NudgeScrollProvider>
      <TabBar
        active="reise"
        onFeedPress={toFeed}
        onMenuPress={() => router.push('/account')}
      />
    </View>
  );
}

/** Reihenfolge Privat, Gruppe, Kiez wie im Feed (Daria, 27.10.2026) */
const JOURNEY_TABS: { key: Mode; label: string }[] = [
  { key: 'private', label: 'Privat' },
  { key: 'groups', label: 'Gruppe' },
  { key: 'kiez', label: 'Kiez' },
  { key: 'everywhere', label: 'Überall' },
];

function Thumb({ entry, size: side }: { entry: JourneyEntry; size: number }) {
  const { challenge } = entry;
  const image = challenge.image ?? challenge.imageAfter ?? challenge.report?.photo;
  const box = { width: side, height: side, borderRadius: side >= 60 ? radius.lg : radius.md };
  if (image) return <Image source={image} style={box} contentFit="cover" />;
  return (
    <View style={[box, styles.thumbFallback]}>
      <Cat height={side * 0.55} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // GroupBar und GroupsEmpty bringen 16 pt Rand mit; hier steht schon der Rand der Seite
  bleed: { marginHorizontal: -FEED_INSET },
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  // Abstand zwischen den Abschnitten aus der Rolle `block` (Daria, 2026-11-29: „immer noch nicht genug space“),
  // Seitenrand aus `usePageGutter()`, wie auf allen Seiten
  content: { paddingTop: space[24] },
  // Unter der Krone (PageHeadAside in Screen.tsx), auf der Höhe des ersten Abschnitts
  asideIndex: { paddingTop: space[32] },
  tasks: { gap: space[8] },
  journeyHead: { gap: space[8] },
  flex: { flex: 1, gap: space[2] },
  pressed: { opacity: 0.8 },
  headBleed: { marginTop: -space[8] },
  saying: { ...text.saying, color: color.text.primary },
  // Desktop: Überschrift in Zeile 2 des Rasters wie auf allen Seiten, mit ihren Kleinbuchstaben auf der Linie des
  // ersten Icons der Seitenleiste und von „Auf dieser Seite“ (Maria, 2026-12-21: „bei Text immer die Line-Height so
  // setzen, dass die kleinen Buchstaben die Höhe ausfüllen“). Dieselbe Rechnung wie im Chat (`ROW_TWO` +
  // `pageHeadDeskTop`); die 24 oben in `content` heben `headBleed` (−8) und der PageHead am Desktop (−16) auf.
  heroDesk: { paddingTop: ROW_TWO + pageHeadDeskTop() },
  // Klartext: Icons stehen mit einem Wortabstand zum Text, nie eingeklemmt (Daria, 2026-11-29)
  // Mittig und mit Luft darüber und darunter (Daria, 2026-12-02: „zentrieren und mehr Space“)
  community: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: appLook.isKlartext ? space[6] : 3, rowGap: space[8], paddingVertical: space[24] },
  communityIcons: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  // „Diese Community braucht Dich“ in einer Farbe, Text wie Icons (Daria, 08.11.2026)
  communityText: { ...text.label, color: color.icon.large },
  shrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  task: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    // Die eine Aufgabe als Papierstück in Senf, die einzige laute Fläche über den Zielen (Daria, 2026-11-28)
    borderRadius: page.tileRadius,
    backgroundColor: color.turnCard.bg,
    // Klartext: so breit wie der Inhalt, ohne Senf, eine feine Linie in Tinte. Senf heißt gewählt, und die Karte stand
    // über die ganze Breite, obwohl nur Bild, zwei Zeilen und Pfeil darin stehen (Daria, 2026-11-30: „Diese Farbe und
    // dieses Prinzip stören hier, auch ist die zuu laaaang“)
    ...(appLook.isKlartext
      ? { alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: 'transparent', borderWidth: 1, borderColor: color.text.primary, gap: space[16], ...(shapes.outlined ? null : { borderWidth: 0, backgroundColor: shapes.fill }) }
      : null),
  },
  // Eine Hierarchie auf der ganzen Seite (2026-11-29): Kartentitel `cardTitle`, Nebenzeile `body`
  taskTitle: { ...text.cardTitle, color: color.turnCard.ink },
  sub: { ...text.body, color: color.turnCard.inkSoft },
  thumbFallback: { backgroundColor: color.bg.screen, ...groundStyle, alignItems: 'center', justifyContent: 'center' },
}));
