import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { Text } from '@kiezcoins/ui/components/T';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@kiezcoins/ui/components/ActionBar';
import { BountyBadge, StatusBadge } from '../components/Badges';
import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation } from '@kiezcoins/ui/components/Content';
import { Segments } from '../components/FeedHeader';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { PageHead } from '@kiezcoins/ui/components/SubScreen';
import { NavigationBar } from '@kiezcoins/ui/components/NavigationBar';
import { formatDayMonthShort, formatDurationSince, formatRelative, formatRemainingShort, nameInText, meInProgress } from '../data/format';
import { useRequireKiez } from '../data/kiez';
import { isGroupDone } from '../data/journey';
import { useStore } from '../data/store';
import { SHOW_OPERATION_NAME, type Challenge, type User } from '../data/types';
import { FEED_WALL_WIDTH, useAppDimensions, useDesktop, useGap, usePageGutter } from '@kiezcoins/ui/theme/layout';
import type { Gaps } from '@kiezcoins/ui/theme/gap';
import { useDesktopContentWidth } from '@kiezcoins/ui/components/desktopColumns';
import { themed, color, page, radius, size, space, stroke, text, withAlpha, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { askCrosspost, DELETE_TEXT, DELETE_TITLE, nounOf, restoreWithChoice } from '../components/CrosspostDialog';
import { crosspostTargets, loadOwnCrossposts, platformLabel, type CrosspostState } from '../data/crosspost';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { isParticipant } from '../data/weChallenge';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../lib/feedLink';

/** Reihenfolge: zuerst, was noch änderbar ist, dann was läuft, dann Entwürfe, dann Erledigtes */
const ORDER: Record<string, number> = {
  open: 0,
  accepted: 1,
  reported: 1,
  payment_open: 1,
  paid_marked: 1,
  rejected: 1,
  draft: 2,
  confirmed: 3,
  paid: 3,
  closed: 3,
};

/** Eine Seite pro Challenge, erledigte Gruppenaufgaben und gelöschte jeweils zusammen auf einer Seite. */
type Page =
  | { kind: 'challenge'; challenge: Challenge }
  | { kind: 'groupDone'; challenges: Challenge[] }
  | { kind: 'deleted'; challenges: Challenge[] };

// Löschen bis jemand annimmt: Entwürfe, offene und geschlossene (Migration 20261021000300)
const deletable = (c: Challenge) =>
  c.status === 'draft' || ((c.status === 'open' || c.status === 'closed') && !c.assigneeId);

/**
 * Route `manage` („Meine Posts“, bis 2026-11-01 „Deine Challenges“). Erreichbar über „Verwalten“ an eigenen Posts im Feed und im Detail.
 * Jede eigene Challenge ist eine Karte fast in Bildschirmhöhe. Mehrere Karten wechselt man durch Wischen nach oben oder unten.
 * Der Switch oben zeigt statt der laufenden die geschlossenen und gelöschten Challenges, dort ohne „Neue Challenge“.
 */
export default function ManageChallenges() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const requireKiez = useRequireKiez();
  const { challenges, users, groups, currentUserId, dispatch, mode } = useStore();
  // Weiterposts je Post für die Karten (Daria, 15.11.2026)
  const [crossposts, setCrossposts] = useState<Map<string, CrosspostState[]>>(new Map());
  useEffect(() => {
    if (mode === 'live') loadOwnCrossposts().then(setCrossposts);
  }, [mode, challenges.length]);
  // `archiv=1`: gleich im Reiter „Archiv“ öffnen (von „Was Du so machst“, In Gruppen)
  // `fokus=<id>`: vom Zahnrad am Post, zu dieser Karte scrollen und sie hervorheben (Daria, 2026-11-16)
  const { archiv: archiveParam, fokus } = useLocalSearchParams<{ archiv?: string; fokus?: string }>();
  const [focused, setFocused] = useState<string | undefined>(fokus);
  const focusColor = useFocusColor();
  const lists = useRef<{ active: FlatList<Page> | null; archive: FlatList<Page> | null }>({ active: null, archive: null });
  const [pageHeight, setPageHeight] = useState(0);
  // Aktuelle Seite je Reiter, für „2 von 5“
  const [index, setIndex] = useState({ active: 0, archive: 0 });
  const [heights, setHeights] = useState<Record<string, number>>({});
  // Archiv: geschlossene und gelöschte Challenges. Wischen nach links oder Tippen auf den Reiter wechselt.
  const [archive, setArchive] = useState(false);
  const archiveRef = useRef(false);
  const { width } = useAppDimensions();
  // Desktop (Designprinzipien, Daria 2026-11-29: „How is this best practice?“): kein Blättern und Einrasten, die Seite
  // rollt als Ganzes. Ab 680 px stehen die Einträge als Zeilen mit Bild links, ab 1200 px als Raster zu zweit.
  // Die Hauptaktion steht neben dem Umschalter statt als Leiste quer über der Liste.
  const { desktop, wideNav } = useDesktop();
  useDesktopContentWidth(desktop && wideNav ? FEED_WALL_WIDTH : undefined);
  const g = useGap();
  const gutter = usePageGutter();
  const deskScroll = useRef<ScrollView>(null);
  const deskListY = useRef(0);
  const deskRowY = useRef<Record<string, number>>({});
  const pager = useRef<ScrollView>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const progress = useMemo(
    () => scrollX.interpolate({ inputRange: [0, Math.max(width, 1)], outputRange: [0, 1], extrapolate: 'clamp' }),
    [scrollX, width],
  );
  const onPagerScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: false,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          // Ab der Hälfte gilt der andere Reiter: Pille, Seitenzahl und Button wechseln mit
          const next = e.nativeEvent.contentOffset.x > width / 2;
          if (next !== archiveRef.current) {
            archiveRef.current = next;
            setArchive(next);
          }
        },
      }),
    [scrollX, width],
  );
  const showTab = (key: 'active' | 'archive') =>
    pager.current?.scrollTo({ x: key === 'archive' ? width : 0, animated: true });
  const openedArchive = useRef(false);
  useEffect(() => {
    if (archiveParam === '1' && desktop && !openedArchive.current) {
      openedArchive.current = true;
      setArchive(true);
      return;
    }
    if (archiveParam !== '1' || openedArchive.current || !pageHeight || !width) return;
    openedArchive.current = true;
    pager.current?.scrollTo({ x: width, animated: false });
    archiveRef.current = true;
    setArchive(true);
  }, [archiveParam, pageHeight, width, desktop]);

  const { activePages, archivePages } = useMemo(() => {
    // „Meine Posts“ zeigt alle eigenen Beiträge: Challenges und Bilder (Daria, 2026-11-02)
    const own = challenges.filter((c) => c.authorId === currentUserId);
    const inArchive = (c: Challenge) => c.status === 'closed' || c.status === 'deleted' || isGroupDone(c);
    const active = own
      .filter((c) => !inArchive(c))
      .sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || b.createdAt.localeCompare(a.createdAt));
    const activePages: Page[] = active.map((challenge) => ({ kind: 'challenge', challenge }));
    const closed = own
      .filter((c) => c.status === 'closed')
      .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''));
    const deleted = own
      .filter((c) => c.status === 'deleted')
      .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));
    // Erledigte Gruppenaufgaben: selbst erstellt oder angenommen
    const groupDone = challenges
      .filter((c) => isGroupDone(c) && (c.authorId === currentUserId || isParticipant(c, currentUserId)))
      .sort((a, b) => (b.confirmedAt ?? '').localeCompare(a.confirmedAt ?? ''));
    const list: Page[] = [];
    if (groupDone.length) list.push({ kind: 'groupDone', challenges: groupDone });
    list.push(...closed.map((challenge): Page => ({ kind: 'challenge', challenge })));
    if (deleted.length) list.push({ kind: 'deleted', challenges: deleted });
    return { activePages, archivePages: list };
  }, [challenges, currentUserId]);

  // Fokus: Reiter wählen, zur Karte scrollen (noch einmal, wenn die Höhen gemessen sind), Rahmen nach 2,5 s weg
  const focusDone = useRef(false);
  useEffect(() => {
    if (desktop) {
      if (!fokus || focusDone.current) return;
      const inArchive = archivePages.some((p) => p.kind === 'challenge' && p.challenge.id === fokus);
      if (inArchive) setArchive(true);
      focusDone.current = true;
      const go = () => {
        const y = deskRowY.current[fokus];
        if (y !== undefined) deskScroll.current?.scrollTo({ y: deskListY.current + y - space[16], animated: true });
      };
      const first = setTimeout(go, 300);
      const off = setTimeout(() => setFocused(undefined), 2500);
      return () => {
        clearTimeout(first);
        clearTimeout(off);
      };
    }
    if (!fokus || focusDone.current || !pageHeight || !width) return;
    const inActive = activePages.findIndex((p) => p.kind === 'challenge' && p.challenge.id === fokus);
    const inArchive = archivePages.findIndex((p) => p.kind === 'challenge' && p.challenge.id === fokus);
    const tab = inActive >= 0 ? 'active' : inArchive >= 0 ? 'archive' : null;
    if (!tab) return;
    focusDone.current = true;
    const i = tab === 'active' ? inActive : inArchive;
    if (tab === 'archive') {
      pager.current?.scrollTo({ x: width, animated: false });
      archiveRef.current = true;
      setArchive(true);
    }
    const go = (animated: boolean) => lists.current[tab]?.scrollToIndex({ index: i, animated, viewPosition: 0 });
    const first = setTimeout(() => go(false), 50);
    const again = setTimeout(() => go(true), 400);
    const off = setTimeout(() => setFocused(undefined), 2500);
    return () => {
      clearTimeout(first);
      clearTimeout(again);
      clearTimeout(off);
    };
  }, [fokus, pageHeight, width, activePages, archivePages, desktop]);

  // Neu erstellen: dasselbe Blatt wie über dem Feed, mit allen Arten und Post vorausgewählt (Daria, 07.11.2026)
  const create = () => router.dismissTo(feedHref({ erstellen: '1' }));
  // Vorher-Nachher: zurück zum Timer bzw. Nachher (Route vorher-nachher/[id])
  // Entwurf in einer Gruppe: im Formular der Gruppe (Daria, 30.10.2026)
  const openDraft = (c: Challenge) =>
    c.type === 'before_after'
      ? router.push({ pathname: '/before-after/[id]', params: { id: c.id } })
      : c.groupId
        ? router.push({ pathname: '/groups/[id]/task', params: { id: c.groupId, draftId: c.id } })
        : requireKiez() && router.push({ pathname: '/challenge/create/step-1', params: { draftId: c.id } });
  // Kopie: neue Challenge mit Foto, Titel, Text, Ort und Bounty der alten. Gruppenaufgaben bleiben in ihrer Gruppe.
  const copy = (c: Challenge) =>
    c.groupId
      ? router.push({ pathname: '/groups/[id]/task', params: { id: c.groupId, copyOf: c.id } })
      : requireKiez() && router.push({ pathname: '/challenge/create/step-1', params: { copyOf: c.id } });

  const close = (c: Challenge) =>
    Alert.alert(
      'Challenge schließen?',
      c.groupId
        ? 'Deine Gruppenmitglieder können diese Challenge danach nicht mehr annehmen. Sie bleibt im Feed sichtbar.'
        : 'Deine Nachbar:innen können diese Challenge danach nicht mehr annehmen. Sie bleibt im Feed sichtbar.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Schließen', style: 'destructive', onPress: () => dispatch({ type: 'close', id: c.id }) },
      ],
    );

  const remove = (c: Challenge) => {
    if (!deletable(c)) {
      const running = !!c.assigneeId;
      Alert.alert(
        'Löschen geht nicht mehr',
        running
          ? 'Jemand hat die Challenge schon angenommen. Damit niemand umsonst loszieht, lässt sie sich nicht mehr löschen. Der Kundenservice hilft Dir weiter.'
          : 'Erledigte Challenges bleiben in der Timeline sichtbar. Der Kundenservice hilft Dir weiter.',
        [
          { text: 'OK', style: 'cancel' },
          {
            text: 'Kundenservice',
            onPress: () =>
              router.push({
                pathname: '/account/support',
                params: { text: `Ich möchte meine Challenge „${c.title || 'Ohne Titel'}“ löschen. Grund: ` },
              }),
          },
        ],
      );
      return;
    }
    const isDraft = c.status === 'draft';
    const ask = () => Alert.alert(
      isDraft ? 'Entwurf löschen?' : DELETE_TITLE[nounOf(c)],
      isDraft ? 'Das lässt sich nicht rückgängig machen.' : DELETE_TEXT[nounOf(c)],
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: () => dispatch({ type: isDraft ? 'deleteDraft' : 'delete', id: c.id }),
        },
      ],
    );
    if (isDraft) return ask();
    // Weitergepostet: Rückfrage mit Schaltern pro Plattform
    crosspostTargets(c.id, 'delete').then((targets) => {
      if (!targets.length) return ask();
      askCrosspost('delete', targets, c).then((crosspost) => crosspost && dispatch({ type: 'delete', id: c.id, crosspost }));
    });
  };

  const purge = (c: Challenge) =>
    Alert.alert(
      'Endgültig löschen?',
      'Die Challenge verschwindet samt Kommentaren. Das lässt sich nicht rückgängig machen.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Endgültig löschen', style: 'destructive', onPress: () => dispatch({ type: 'purge', id: c.id }) },
      ],
    );

  // Karten kürzer als der Bildschirm, damit die nächste unten herausschaut (Daria, 2026-11-02)
  // Karte nur so hoch wie ihr Inhalt braucht, höchstens 85 % der Seite (Daria, 2026-11-02)
  // Das Foto steht groß über dem Text, die Einträge sind deshalb hoch (Daria, 2026-11-28)
  const itemHeight = Math.round(Math.min(pageHeight * 0.9, 560));
  // Im Browser rastet die Liste nicht ein, sie rollt frei. Dort begrenzt nichts die Höhe eines Eintrags: Die Grenze
  // schnitt in flachen Fenstern und auf kleinen Handys „Bearbeiten“, „Löschen“ und die Trennlinie ab (Daria, 2026-11-29).
  const entryLimit = Platform.OS === 'web' ? undefined : itemHeight;
  // Challenge-Karten sind so hoch wie ihr Inhalt, ohne Leerraum über den Knöpfen (Daria, 2026-11-05).
  // Die Höhen messen wir, damit das Einrasten beim Wischen trotzdem genau am Kartenanfang landet.
  const keyOf = (p: Page) => (p.kind === 'challenge' ? p.challenge.id : p.kind);
  const renderList = (pages: Page[], tab: 'active' | 'archive') => {
    const heightOf = (p: Page) => (p.kind === 'challenge' ? (heights[keyOf(p)] ?? itemHeight) : itemHeight);
    const offsets = pages.reduce<number[]>((all, p, i) => [...all, i === 0 ? 0 : all[i - 1] + heightOf(pages[i - 1])], []);
    const lastHeight = pages.length ? heightOf(pages[pages.length - 1]) : itemHeight;
    const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!itemHeight) return;
      const y = e.nativeEvent.contentOffset.y;
      const next = offsets.reduce((best, o, i) => (Math.abs(o - y) < Math.abs(offsets[best] - y) ? i : best), 0);
      if (next !== index[tab]) setIndex((all) => ({ ...all, [tab]: next }));
    };
    const measure = (key: string) => (e: LayoutChangeEvent) => {
      const h = Math.round(e.nativeEvent.layout.height);
      if (heights[key] !== h) setHeights((all) => ({ ...all, [key]: h }));
    };
    return (
      <View style={{ width, height: pageHeight }}>
        {pages.length === 0 ? (
          <View style={styles.empty}>
            {tab === 'archive' ? (
              <Explanation
                question="Was liegt im Archiv?"
                answer="Hier liegen später Deine geschlossenen und gelöschten Challenges und erledigte We-Challenges aus Deinen Gruppen."
              />
            ) : (
              <Explanation
                question="Wie starte ich eine Challenge?"
                answer="Du hast noch keine laufende Challenge. Fange mit einem Foto an."
              />
            )}
          </View>
        ) : (
          <FlatList
            ref={(r) => {
              lists.current[tab] = r;
            }}
            onScrollToIndexFailed={() => undefined}
            data={pages}
            keyExtractor={keyOf}
            snapToOffsets={offsets}
            decelerationRate="fast"
            contentContainerStyle={{ paddingBottom: Math.max(pageHeight - lastHeight, 0) }}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={32}
            getItemLayout={(_, i) => ({ length: heightOf(pages[i]), offset: offsets[i] ?? 0, index: i })}
            renderItem={({ item: page, index: i }) => {
              const hasNext = i < pages.length - 1;
              if (page.kind === 'groupDone') {
                return (
                  <View style={[styles.page, { height: itemHeight }]}>
                    <GroupDoneCard
                      challenges={page.challenges}
                      userId={currentUserId}
                      groupName={(id) => groups.find((g) => g.id === id)?.name}
                      onOpen={(c) => router.push(`/challenge/${c.id}`)}
                    />
                  </View>
                );
              }
              if (page.kind === 'deleted') {
                return (
                  <View style={[styles.page, { height: itemHeight }]}>
                    <DeletedCard
                      challenges={page.challenges}
                      onOpen={(c) => router.push(`/challenge/${c.id}`)}
                      onEdit={(c) => requireKiez() && router.push(`/challenge/${c.id}/edit`)}
                      onRestore={(c) => (c.groupId || requireKiez()) && restoreWithChoice(c).then((crosspost) => crosspost && dispatch({ type: 'restore', id: c.id, crosspost }))}
                      onPurge={purge}
                    />
                  </View>
                );
              }
              const item = page.challenge;
              return (
                <View style={[styles.page, { maxHeight: entryLimit }]} onLayout={measure(item.id)}>
                  {focused === item.id ? <View pointerEvents="none" style={[styles.focusRing, { borderColor: focusColor }]} /> : null}
                  <ChallengeCard
                    challenge={item}
                    assignee={users.find((u) => u.id === item.assigneeId)}
                    onOpen={() => (item.status === 'draft' ? openDraft(item) : router.push(`/challenge/${item.id}`))}
                    onEdit={() => (item.status === 'draft' || meInProgress(item) ? openDraft(item) : router.push(`/challenge/${item.id}/edit`))}
                    onClose={() => close(item)}
                    onCopy={() => copy(item)}
                    onDelete={() => remove(item)}
                    onComments={() => router.push({ pathname: '/challenge/[id]', params: { id: item.id, kommentare: '1' } })}
                    hasNext={hasNext}
                    crossposts={crossposts.get(item.id)}
                  />
                </View>
              );
            }}
          />
        )}
      </View>
    );
  };

  const pages = archive ? archivePages : activePages;
  const current = Math.min(index[archive ? 'archive' : 'active'], Math.max(pages.length - 1, 0));

  const renderEntry = (p: Page, layout: EntryLayout) => {
    if (p.kind === 'groupDone') {
      return (
        <GroupDoneCard
          challenges={p.challenges}
          userId={currentUserId}
          groupName={(id) => groups.find((x) => x.id === id)?.name}
          onOpen={(c) => router.push(`/challenge/${c.id}`)}
          fill={false}
        />
      );
    }
    if (p.kind === 'deleted') {
      return (
        <DeletedCard
          challenges={p.challenges}
          onOpen={(c) => router.push(`/challenge/${c.id}`)}
          onEdit={(c) => requireKiez() && router.push(`/challenge/${c.id}/edit`)}
          onRestore={(c) => (c.groupId || requireKiez()) && restoreWithChoice(c).then((crosspost) => crosspost && dispatch({ type: 'restore', id: c.id, crosspost }))}
          onPurge={purge}
          fill={false}
        />
      );
    }
    const item = p.challenge;
    return (
      <ChallengeCard
        challenge={item}
        assignee={users.find((u) => u.id === item.assigneeId)}
        onOpen={() => (item.status === 'draft' ? openDraft(item) : router.push(`/challenge/${item.id}`))}
        onEdit={() => (item.status === 'draft' || meInProgress(item) ? openDraft(item) : router.push(`/challenge/${item.id}/edit`))}
        onClose={() => close(item)}
        onCopy={() => copy(item)}
        onDelete={() => remove(item)}
        onComments={() => router.push({ pathname: '/challenge/[id]', params: { id: item.id, kommentare: '1' } })}
        hasNext={false}
        crossposts={crossposts.get(item.id)}
        layout={layout}
        g={g}
      />
    );
  };

  if (desktop) {
    const layout: EntryLayout = wideNav ? 'tile' : 'row';
    // Sammelseiten des Archivs (erledigte We-Challenges, Gelöschte) stehen über die ganze Breite, Posts im Raster
    const rows: Page[][] = [];
    for (const p of pages) {
      const last = rows[rows.length - 1];
      if (layout === 'tile' && p.kind === 'challenge' && last && last.length === 1 && last[0].kind === 'challenge') last.push(p);
      else rows.push([p]);
    }
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <NavigationBar title="" variant="back" onLeadingPress={() => goBack()} />
        <ScrollView ref={deskScroll} style={styles.flex} contentContainerStyle={[styles.deskContent, { paddingHorizontal: gutter, paddingBottom: g.block }]}>
          <PageHead
            motif={{ icon: 'ship', tint: color.accountCards.posts }}
            title={t('Meine Posts')}
            note={activePages.length ? t('{count} aktuell', { count: activePages.length }) : undefined}
          />
          <View style={[styles.deskTools, { gap: g.item, marginTop: g.item, marginBottom: g.block }]}>
            <View style={styles.deskSwitch}>
              <Segments
                tabs={[
                  { key: 'active', label: 'Aktuell' },
                  { key: 'archive', label: 'Archiv' },
                ]}
                selectedKey={archive ? 'archive' : 'active'}
                onChange={(key) => setArchive(key === 'archive')}
                accent
              />
            </View>
            {/* Hauptaktion am rechten Rand der Spalte, auf einer Linie mit dem Umschalter */}
            {archive ? null : <Button label="Neue Challenge" onPress={create} style={styles.deskCreate} />}
          </View>
          {pages.length === 0 ? (
            archive ? (
              <Explanation question="Was liegt im Archiv?" answer="Hier liegen später Deine geschlossenen und gelöschten Challenges und erledigte We-Challenges aus Deinen Gruppen." />
            ) : (
              <Explanation question="Wie starte ich eine Challenge?" answer="Du hast noch keine laufende Challenge. Fange mit einem Foto an." />
            )
          ) : (
            <View onLayout={(e) => (deskListY.current = e.nativeEvent.layout.y)}>
              {rows.map((row, r) => (
                <View
                  key={row.map(keyOf).join('+')}
                  style={[
                    styles.deskRow,
                    { gap: g.gutter, paddingBottom: g.block / 2, marginBottom: r < rows.length - 1 ? g.block / 2 : 0 },
                    r < rows.length - 1 && styles.deskRowLine,
                  ]}
                  onLayout={(e) => row.forEach((p) => (deskRowY.current[keyOf(p)] = e.nativeEvent.layout.y))}
                >
                  {row.map((p) => (
                    <View key={keyOf(p)} style={[styles.flex, layout === 'tile' && p.kind === 'challenge' && styles.deskTile]}>
                      {p.kind === 'challenge' && focused === p.challenge.id ? (
                        <View pointerEvents="none" style={[styles.deskFocus, { borderColor: focusColor, margin: -g.inner }]} />
                      ) : null}
                      {renderEntry(p, layout)}
                    </View>
                  ))}
                  {/* Ein einzelner Post in der letzten Reihe behält die halbe Breite */}
                  {layout === 'tile' && row.length === 1 && row[0].kind === 'challenge' ? <View style={styles.flex} /> : null}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavigationBar
        title=""
        variant="back"
        onLeadingPress={() => (goBack())}
      />
      {/* Großer Kopf wie auf allen Unterseiten, das Schiffchen bildet nur der Kiez-Look aus (Daria, 2026-11-28) */}
      <PageHead motif={{ icon: 'ship', tint: color.accountCards.posts }} title={t('Meine Posts')} note={pages.length > 1 ? t('{current} von {pages}', { current: current + 1, pages: pages.length }) : undefined} fixed />
      <View style={styles.switch}>
        <Segments
          tabs={[
            { key: 'active', label: 'Aktuell' },
            { key: 'archive', label: 'Archiv' },
          ]}
          selectedKey={archive ? 'archive' : 'active'}
          onChange={showTab}
          // Papierweiß nur im Feed, hier in der Akzentfarbe (Daria, 2026-11-15)
          accent
          progress={progress}
        />
      </View>
      <View style={styles.flex} onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}>
        {pageHeight > 0 ? (
          <Animated.ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            onScroll={onPagerScroll}
            scrollEventThrottle={16}
          >
            {renderList(activePages, 'active')}
            {renderList(archivePages, 'archive')}
          </Animated.ScrollView>
        ) : null}
      </View>
      {archive ? (
        <View style={{ height: insets.bottom }} />
      ) : (
        <ActionBar>
          <Button label="Neue Challenge" onPress={create} />
        </ActionBar>
      )}
    </View>
  );
}

/** „Mastodon“, bei laufendem oder gescheitertem Weiterpost mit Stand in Klammern */
function crosspostText(x: CrosspostState): string {
  const name = platformLabel(x.platform);
  if (x.status === 'running') return `${name} (${t('läuft')})`;
  if (x.status === 'error') return `${name} (${t('fehlgeschlagen')})`;
  return name;
}

type CardProps = {
  challenge: Challenge;
  assignee?: User;
  onOpen: () => void;
  onEdit: () => void;
  onClose: () => void;
  /** Bei geschlossenen Challenges */
  onCopy: () => void;
  onDelete: () => void;
  /** Kachel „Kommentare“: Challenge mit den Kommentaren öffnen */
  onComments: () => void;
  hasNext: boolean;
  /** Weiterposts dieses Posts (Daria, 15.11.2026) */
  crossposts?: CrosspostState[];
  /** `stack` am Handy, `row` ab 680 px (Bild links), `tile` im Raster ab 1200 px */
  layout?: EntryLayout;
  /** Abstandsrollen zur Breite, nur am Desktop */
  g?: Gaps;
};

type EntryLayout = 'stack' | 'row' | 'tile';

function ChallengeCard({ challenge: c, assignee, onOpen, onEdit, onClose, onCopy, onDelete, onComments, hasNext, crossposts, layout = 'stack', g }: CardProps) {
  const router = useRouter();
  const isDraft = c.status === 'draft';
  // Vorher-Nachher hat nach dem Posten nichts zu bearbeiten oder zu schließen
  const isBeforeAfter = c.type === 'before_after';
  const isOpen = c.status === 'open' && !c.assigneeId && !isBeforeAfter;
  const canDelete = deletable(c);
  // Zeitleiste nur bei Aufgaben mit Frist: Ein Foto läuft nicht ab (Daria, 2026-11-05)
  const showTimeBar = isOpen && !isDraft && c.type !== 'photo';
  // Bilder und Textposts laufen nicht ab und lassen sich nicht schließen (Daria, 2026-11-10)
  const isPost = c.type === 'photo';

  const state = isDraft
    ? {
        value: 'Entwurf',
        hint: isBeforeAfter ? (c.timerStartedAt ? 'Me-Challenge, Timer läuft' : 'Me-Challenge, Timer noch nicht gestartet') : 'Nur für Dich sichtbar',
      }
    : meInProgress(c)
      ? { value: 'Läuft', hint: c.timerStartedAt ? t('Timer läuft') : formatRemainingShort(c.deadline) }
    : (isBeforeAfter || isPost) && c.status === 'open'
      ? { value: 'Gepostet', hint: formatRelative(c.createdAt) }
    : isOpen
      ? { value: 'Offen', hint: formatRemainingShort(c.deadline) }
      : c.assigneeId
        ? {
            value: 'Angenommen',
            hint: [assignee ? t('von {name}', { name: nameInText(assignee) }) : null, c.acceptedAt ? t('am {date}', { date: formatDayMonthShort(c.acceptedAt) }) : null]
              .filter(Boolean)
              .join(' '),
          }
        : c.status === 'closed'
          ? { value: 'Geschlossen', hint: c.closedAt ? t('am {date}', { date: formatDayMonthShort(c.closedAt) }) : '' }
          : { value: 'Erledigt', hint: c.confirmedAt ? t('am {date}', { date: formatDayMonthShort(c.confirmedAt) }) : '' };
  const photo = c.image ?? c.imageAfter ?? c.imageBefore;

  const hasStats = (c.views ?? 0) > 0 || (!isDraft && (c.likeCount ?? 0) > 0) || c.comments.length > 0 || !(showTimeBar || isDraft || isPost);
  // Ohne Karte (Daria, 2026-11-28). Foto groß, Titel in der Unbounded, Status als leise Zeile, Zahlen nur, wenn
  // es etwas zu zählen gibt. Rangfolge der Aktionen über die Form: Umriss für die Aufgabe des Eintrags, Text für den Rest.
  // Desktop: Abstände aus den Rollen (Designprinzipien). Titel und Nebenzeile `inner`, Teile des Eintrags `item`.
  // Die Linie zwischen den Einträgen zieht die Liste, nicht der Eintrag. Knöpfe behalten ihre eigene Breite.
  const desk = layout !== 'stack' && g ? g : undefined;
  const buttonStyle = desk ? undefined : styles.flex;
  const photoEl = photo ? (
    <Image source={photo} style={desk ? (layout === 'row' ? styles.rowPhoto : styles.tilePhoto) : styles.barePhoto} contentFit="cover" />
  ) : null;
  return (
    <View style={desk ? [layout === 'row' && styles.deskEntryRow, { gap: layout === 'row' ? desk.gutter : desk.item }] : styles.bare}>
      {desk && layout === 'row' && photo ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('{title} öffnen', { title: t(cardTitle(c)) })} onPress={onOpen} style={({ pressed }) => [pressed && styles.pressed]}>
          {photoEl}
        </Pressable>
      ) : null}
      <View style={desk ? [styles.flex, { gap: desk.item }] : styles.bareInner}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('{title} öffnen', { title: t(cardTitle(c)) })}
        onPress={onOpen}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        {desk && layout === 'row' ? null : photoEl}
        <View style={[styles.bareHead, desk && { marginTop: layout === 'tile' && photo ? desk.item : 0 }]}>
          <Text style={[styles.bareTitle, styles.flex]} numberOfLines={2}>
            {cardTitle(c)}
          </Text>
          {c.bountyAmount ? <BountyBadge amount={c.bountyAmount} /> : null}
        </View>
        <Text style={[styles.bareMeta, desk && { marginTop: desk.inner }]} numberOfLines={1}>
          {[t(state.value), state.hint ? t(state.hint) : null, c.veryPrivate ? t('Nicht teilbar') : t('Link an')].filter(Boolean).join('  ·  ')}
        </Text>
        {crossposts?.length ? (
          <Text style={styles.bareMeta} numberOfLines={2}>
            {t('Weitergepostet: {list}', { list: crossposts.map(crosspostText).join(', ') })}
          </Text>
        ) : null}
      </Pressable>
      {c.text ? (
        <Text style={styles.bareBody} numberOfLines={2}>
          {c.text}
        </Text>
      ) : null}
      {showTimeBar ? <TimeBar createdAt={c.createdAt} deadline={c.deadline} /> : null}
      {hasStats ? (
        <View style={styles.bareStats}>
          {(c.views ?? 0) > 0 ? <IconStat icon="eye-filled" value={String(c.views)} label={c.views === 1 ? 'Ansicht' : 'Ansichten'} /> : null}
          {!isDraft && (c.likeCount ?? 0) > 0 ? (
            <IconStat
              icon="heart"
              value={String(c.likeCount)}
              label={c.likeCount === 1 ? 'Like' : 'Likes'}
              onPress={() => router.push({ pathname: '/challenge/[id]/likes', params: { id: c.id } })}
            />
          ) : null}
          {c.comments.length > 0 ? (
            <IconStat icon="comment-filled" value={String(c.comments.length)} label={c.comments.length === 1 ? 'Kommentar' : 'Kommentare'} onPress={isDraft ? undefined : onComments} />
          ) : null}
          {showTimeBar || isDraft || isPost ? null : <IconStat icon="clock-filled" value={formatDurationSince(c.createdAt)} label="online" />}
        </View>
      ) : null}
      <View style={[styles.bareActions, desk && styles.deskActions]}>
        {isDraft ? (
          <Button label="Weiter bearbeiten" onPress={onEdit} style={buttonStyle} />
        ) : meInProgress(c) ? (
          <Button icon="camera" label="Nachher aufnehmen" onPress={onEdit} style={buttonStyle} />
        ) : c.status === 'closed' ? (
          <Button label="Kopie erstellen" onPress={onCopy} style={buttonStyle} />
        ) : isOpen && !c.riddle ? (
          // Ein veröffentlichtes Rätsel lässt sich nicht bearbeiten, wie beim Stift im Feed (editsDirectly)
          <Button label="Bearbeiten" variant="secondary" onPress={onEdit} style={buttonStyle} />
        ) : (
          <Button label="Ansehen" variant="secondary" onPress={onOpen} style={buttonStyle} />
        )}
        {isOpen && !isPost ? <TextAction label="Schließen" onPress={onClose} /> : null}
        {(meInProgress(c) || c.status === 'closed') && !isDraft ? <TextAction label="Ansehen" onPress={onOpen} /> : null}
        {/* Löschen bleibt ausgegraut tippbar: Die Meldung erklärt, warum es nicht geht */}
        <TextAction label="Löschen" danger muted={!canDelete} onPress={onDelete} />
      </View>
      </View>
    </View>
  );

}

/** Aktion dritten Rangs als reiner Text neben dem Knopf des Eintrags */
function TextAction({ label, onPress, danger, muted }: { label: string; onPress: () => void; danger?: boolean; muted?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.textAction, muted && styles.muted, pressed && styles.pressed]}
    >
      <Text style={[styles.textActionLabel, danger && styles.quietDanger]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Letzte Seite im Archiv: gelöschte Challenges, zugeklappt. Aufgeklappt mit „Bearbeiten“.
 * Erst im Bearbeiten-Screen entscheidet die Person: veröffentlichen oder weiter nicht veröffentlichen.
 */
/** Erledigte Gruppenaufgaben als Liste: Gruppe, ob erstellt oder angenommen, wann erledigt. Tipp öffnet das Detail. */
function GroupDoneCard({
  challenges,
  userId,
  groupName,
  onOpen,
  fill = true,
}: {
  challenges: Challenge[];
  userId: string;
  groupName: (id: string) => string | undefined;
  onOpen: (c: Challenge) => void;
  /** Füllt die Seite beim Blättern; am Desktop so hoch wie der Inhalt */
  fill?: boolean;
}) {
  return (
    <View style={[styles.card, fill ? styles.flex : styles.cardFree]}>
      <View style={styles.badges}>
        <StatusBadge status="confirmed" />
        <Text style={styles.caption}>
          {challenges.length === 1 ? t('1 We-Challenge in der Gruppe') : t('{count} We-Challenges in der Gruppe', { count: challenges.length })}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.deletedList} showsVerticalScrollIndicator={false}>
        {challenges.map((c) => {
          const photo = c.image ?? c.imageAfter ?? c.report?.photo ?? c.imageBefore;
          const mine = c.authorId === userId;
          const title = SHOW_OPERATION_NAME && !mine && c.operationName ? c.operationName : c.title || t('Ohne Titel');
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={title}
              onPress={() => onOpen(c)}
              style={({ pressed }) => [styles.deletedItem, styles.head, pressed && styles.pressed]}
            >
              {photo ? <Image source={photo} style={styles.thumbSmall} contentFit="cover" /> : null}
              <View style={styles.flex}>
                <Text style={styles.deletedTitle} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={styles.caption} numberOfLines={1}>
                  {[
                    c.groupId ? groupName(c.groupId) : null,
                    mine ? t('Erstellt') : t('Angenommen'),
                    c.confirmedAt ? formatDayMonthShort(c.confirmedAt) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Icon name="chevron-right" size={size.icon} color={color.icon.trail ?? color.text.secondary} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function DeletedCard({
  challenges,
  onOpen,
  onEdit,
  onRestore,
  onPurge,
  fill = true,
}: {
  challenges: Challenge[];
  onOpen: (c: Challenge) => void;
  onEdit: (c: Challenge) => void;
  /** Posts samt Likes und Kommentaren zurückholen (Daria, 2026-11-01) */
  onRestore: (c: Challenge) => void;
  onPurge: (c: Challenge) => void;
  fill?: boolean;
}) {
  const [expanded, setExpanded] = useState<string>();

  return (
    <View style={[styles.card, fill ? styles.flex : styles.cardFree]}>
      <View style={styles.badges}>
        <StatusBadge status="deleted" />
        <Text style={styles.caption}>{t('{challenges}, nur für Dich sichtbar', { challenges: challenges.length === 1 ? t('1 Challenge') : t('{challenges} Challenges', { challenges: challenges.length }) })}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.deletedList} showsVerticalScrollIndicator={false}>
        {challenges.map((c) => {
          const open = expanded === c.id;
          const photo = c.image ?? c.imageAfter ?? c.imageBefore;
          return (
            <View key={c.id} style={styles.deletedItem}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={t('{title}, gelöscht. {open}', { title: c.title || t('Ohne Titel'), open: open ? t('Zuklappen') : t('Aufklappen') })}
                onPress={() => setExpanded(open ? undefined : c.id)}
                style={({ pressed }) => [styles.head, pressed && styles.pressed]}
              >
                {photo ? <Image source={photo} style={[styles.thumbSmall, styles.dimmed]} contentFit="cover" /> : null}
                <View style={styles.flex}>
                  <Text style={styles.deletedTitle} numberOfLines={1}>
                    {c.title || 'Ohne Titel'}
                  </Text>
                  <Text style={styles.caption}>
                    {c.type === 'photo' ? `${t('Post')} · ` : ''}
                    {c.deletedAt ? t('Gelöscht am {date}', { date: formatDayMonthShort(c.deletedAt) }) : t('Gelöscht')}
                  </Text>
                </View>
                <View style={open ? styles.chevronUp : styles.chevronDown}>
                  <Icon name="chevron-right" size={size.icon} color={color.icon.trail ?? color.text.secondary} />
                </View>
              </Pressable>
              {open ? (
                <View style={styles.deletedBody}>
                  {c.text ? (
                    <Text style={styles.body} numberOfLines={3}>
                      {c.text}
                    </Text>
                  ) : null}
                  <Text style={styles.caption}>
                    {[
                      c.views === undefined ? null : `${c.views} ${c.views === 1 ? 'Ansicht' : 'Ansichten'}`,
                      `${c.comments.length} Kommentare`,
                      c.bountyAmount ? 'mit Coins' : null,
                      c.edensteine ? 'mit Edensteinen' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {c.type === 'photo' ? (
                    <Button label="Wiederherstellen" onPress={() => onRestore(c)} />
                  ) : (
                    <Button label="Bearbeiten" onPress={() => onEdit(c)} />
                  )}
                  <Button label="Ansehen" variant="secondary" onPress={() => onOpen(c)} />
                  <Button label="Endgültig löschen" variant="danger" onPress={() => onPurge(c)} />
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Titel der Karte: Bilder und Textposts haben meist keinen, dann „Bild“ bzw. „Textpost“ statt „Ohne Titel“ (Daria, 2026-11-10) */
function cardTitle(c: Challenge): string {
  if (c.title.trim()) return c.title;
  if (c.type === 'photo') return c.pages?.length ? 'Textpost' : 'Bild';
  return 'Ohne Titel';
}

/** Lila Leiste: wie viel der Laufzeit schon vorbei ist, darunter seit wann online und wie lange noch */
function TimeBar({ createdAt, deadline }: { createdAt: string; deadline: string }) {
  const start = new Date(createdAt).getTime();
  const end = new Date(deadline).getTime();
  const share = end > start ? Math.min(1, Math.max(0.03, (Date.now() - start) / (end - start))) : 1;
  return (
    <View
      style={styles.timeBar}
      accessible
      accessibilityLabel={t('Seit {seit} online, {noch}', { seit: formatDurationSince(createdAt), noch: formatRemainingShort(deadline) })}
    >
      <View style={styles.timeTrack}>
        <View style={[styles.timeFill, { width: `${share * 100}%` }]} />
      </View>
      <View style={styles.timeLabels}>
        <Text style={styles.caption}>{t('seit {seit} online', { seit: formatDurationSince(createdAt) })}</Text>
        <Text style={styles.caption}>{formatRemainingShort(deadline).replace('Noch', 'noch')}</Text>
      </View>
    </View>
  );
}

/** Zahl mit Icon wie unter den Posts im Feed */
function IconStat({ icon, value, label, onPress }: { icon: 'eye-filled' | 'heart' | 'comment-filled' | 'clock-filled'; value: string; label: string; onPress?: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.iconStat, pressed && onPress ? styles.pressed : null]}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${value} ${label}`}
      onPress={onPress}
      hitSlop={8}
    >
      <Icon name={icon} size={16} color={color.text.secondary} />
      <Text style={styles.iconStatValue} numberOfLines={1}>
        {value}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  flex: { flex: 1 },
  empty: { padding: space[16] },
  // Nur am Handy (am Desktop `deskContent` mit `usePageGutter()`): 16 ist dort der Seitenrand
  switch: { paddingHorizontal: space[16], paddingBottom: space[8] },
  page: { paddingHorizontal: space[16], paddingTop: space[8], paddingBottom: space[12] },
  // Rahmen um die Karte, zu der das Zahnrad am Post geführt hat (Daria, 2026-11-16)
  focusRing: {
    position: 'absolute',
    top: space[8] - stroke.focus * 2,
    bottom: space[12] - stroke.focus * 2,
    left: space[16] - stroke.focus * 2,
    right: space[16] - stroke.focus * 2,
    borderWidth: stroke.focus,
    borderRadius: radius.md + stroke.focus * 2,
    zIndex: 1,
  },
  // Am Desktop zieht die Liste die Linie, die Sammelseite steht ohne eigene
  cardFree: { paddingBottom: 0, borderBottomWidth: 0 },
  // Weniger Rundung, kein Rand (Daria, 2026-11-09): Die Karte hebt sich nur durch ihre Fläche ab
  card: {
    gap: space[16],
    padding: space[16],
    // Ohne Kasten, mit Linie darunter (Daria, 2026-11-28)
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: space[24],
    borderBottomWidth: 1,
    borderBottomColor: color.line.section,
  },
  bare: { gap: space[16], paddingBottom: space[32], borderBottomWidth: 1, borderBottomColor: color.line.section },
  bareInner: { gap: space[16] },
  // Desktop (Designprinzipien 2026-11-29): Die Seite rollt als Ganzes, Abstände aus den Rollen (useGap)
  // Beginnt mit dem Seitenkopf, der seinen Abstand selbst mitbringt
  deskContent: { paddingTop: 0 },
  deskTools: { flexDirection: 'row', alignItems: 'center' },
  // Höchstens 460 px wie die Schalter im Feed (Daria, 2026-11-28: „Viel zu breite switch bei kleiner schrift“)
  deskSwitch: { flex: 1, maxWidth: 460 },
  deskCreate: { marginLeft: 'auto' },
  deskRow: { flexDirection: 'row', alignItems: 'flex-start' },
  deskRowLine: { borderBottomWidth: 1, borderBottomColor: color.line.section },
  deskTile: { minWidth: 0 },
  deskFocus: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderWidth: stroke.focus, borderRadius: radius.md, zIndex: 1 },
  deskEntryRow: { flexDirection: 'row', alignItems: 'flex-start' },
  deskActions: { marginTop: 0 },
  // Zeile: Bild im Format der Posts (4:5), fest breit, damit alle Texte auf derselben Linie beginnen
  rowPhoto: { width: 176, aspectRatio: 4 / 5, borderRadius: page.tileRadius },
  // Raster: Bild 16:9 über dem Text, wächst mit der Spalte
  tilePhoto: { width: '100%', aspectRatio: 16 / 9, borderRadius: page.tileRadius },
  // Das Foto behält sein Format 16:9 und wächst mit der Spalte, statt bei fester Höhe zum Streifen zu werden
  // (Daria, 2026-11-29). In den Apps bleibt die Höhe 190, bis der Eintrag dort geprüft ist: Er rastet ein und ist begrenzt.
  barePhoto: Platform.OS === 'web' ? { width: '100%', aspectRatio: 16 / 9, borderRadius: page.tileRadius } : { width: '100%', height: 190, borderRadius: page.tileRadius },
  bareHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12], marginTop: 13 },
  bareTitle: { ...text.entryTitle, color: color.text.primary },
  bareMeta: { ...text.bodySm, color: color.text.secondary, marginTop: space[6] },
  bareBody: { ...text.bodyLarge, color: color.text.primary },
  bareStats: { flexDirection: 'row', alignItems: 'center', gap: space[24] },
  bareActions: { flexDirection: 'row', alignItems: 'center', gap: space[8], marginTop: space[8] },
  textAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space[12] },
  textActionLabel: { ...text.label, color: color.text.primary },
  timeBar: { gap: space[6] },
  timeTrack: { height: 6, borderRadius: 3, backgroundColor: withAlpha(color.accent.primary, 0.18), overflow: 'hidden' },
  timeFill: { height: 6, borderRadius: 3, backgroundColor: color.accent.primary },
  timeLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: space[8] },
  iconStat: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: 32 },
  iconStatValue: { ...text.label, color: color.text.secondary, fontVariant: ['tabular-nums'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  pressed: { opacity: 0.7 },
  // Mehr Luft zwischen Titel, Badges und Zeit (Daria, 2026-11-28: „Viel zu wenig Raum“)
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8], marginTop: space[12] },
  body: { ...text.body, color: color.text.secondary },
  caption: { ...text.caption, color: color.text.secondary },
  quietDanger: { color: color.accent.error },
  muted: { opacity: 0.35 },
  deletedList: { gap: space[8] },
  deletedItem: {
    gap: space[12],
    padding: space[12],
    borderRadius: radius.md,
    backgroundColor: color.bg.screen, ...groundStyle,
  },
  deletedTitle: { ...text.body, color: color.text.primary },
  deletedBody: { gap: space[12] },
  thumbSmall: { width: 48, height: 48, borderRadius: radius.post },
  dimmed: { opacity: 0.5 },
  chevronDown: { transform: [{ rotate: '90deg' }] },
  chevronUp: { transform: [{ rotate: '-90deg' }] },
}));
