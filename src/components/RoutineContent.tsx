import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { KaterMessage } from './KaterMessage';
import { upcomingCalendarEvents, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { useHiddenEvents } from '@kiezcoins/daten/data/hiddenEvents';
import { savedEvents, type ShowcaseEvent } from '../data/showcase';
import { useCalendarEnabled } from '../data/routine';
import { useStore } from '../data/store';
import { armAutoCheck } from '../data/autoCheck';
import { RoutineList } from './RoutineList';
import { ScrollToView } from './routine/shared';
import { publishRoutineData, useRoutineVersion } from '../data/routineView';
import { addDays, archiveReminder, capitalize, eraseReminder, kindOf, loadReminders, localDate, onlyOnStack, postponeReminder, skipReminderToday, undoPostpone, undoReminderDone, undoReminderSkip, type Reminder, type ReminderEnd } from '@kiezcoins/daten/data/reminders';
import { deleteStack, createStack, loadStacks, moveToStack, renameStack, type Stack } from '@kiezcoins/daten/data/stacks';
import { askStack, askStackName } from './routine/stacks';
import { stackIdOf } from '@kiezcoins/routine/StackChoice';
import { t } from '@kiezcoins/sprache/texts';
import { answerGroupEntry, answerOf, deleteGroupEntry, loadBusy, loadGroupEntries, setGroupEntryDone, type BusySlot, type GroupEntry } from '@kiezcoins/daten/data/groupCalendar';
import { canEditCalendar } from '@kiezcoins/daten/data/groupCalendars';
import type { GroupDays } from './routine/list';
import { themed, color, space, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { FEED_INSET, useColumnGap } from '@kiezcoins/ui/theme/layout';

/**
 * Inhalt der Routine (Daria, 2026-11-09/10): Deine Erinnerungen mit Fortschritt der Woche, oben der Kater.
 * Steht im Feed als Reiter „Routine“ links neben den anderen und als eigene Seite `routine`.
 * Antworten auf die Fragen: Documentation, kiez-coins/offen/2026-11-07_offen_erinnerungen.md.
 */
/** `topPad`: Abstand oben, im Feed derselbe wie bei den anderen Reitern unter dem Umschalter */
export function RoutineContent({
  topPad = space[16],
  bottomPad,
  onScroll,
  calendarInList = true,
  onNewButtonShown,
}: {
  topPad?: number;
  bottomPad: number;
  /** Abstand des schwebenden „Neue Erinnerung“ über der Leiste; der Knopf ist vorerst raus (Daria, 2026-11-28) */
  floatBottom?: number;
  /** Im Feed `false`: Dort liegt der Kalender hinter den Umschaltern (Daria, 2026-11-14) */
  calendarInList?: boolean;
  /** Lage der Liste, z. B. damit der Feed erkennt, ob man ganz oben weiter nach oben zieht */
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Ist „Neue Erinnerung“ ganz zu sehen? Dann blendet der Feed den Plus-Knopf in der Leiste aus (Daria, 2026-11-23) */
  onNewButtonShown?: (shown: boolean) => void;
}) {
  // Zwischen den Abschnitten (Kalender, Tag, Deine Stapel) der Abstand „Zwischen Blöcken“ (Maria, 2026-12-21: „insgesamt
  // mehr Platz zwischen Abschnitten“), am Handy 40 statt 32
  const g = useColumnGap();
  const router = useRouter();
  const [list, setList] = useState<Reminder[] | null | undefined>(undefined);
  // Stapel (Daria, 2026-11-30); `null` ohne Netz, dann zeigt die Routine keine
  const [stacks, setStacks] = useState<Stack[] | null>(null);
  // Termine aus verbundenen Kalendern, als Termine angezeigt (Daria, 2026-11-10)
  const [allEvents, setEvents] = useState<CalendarEvent[]>([]);
  // Einzeln ausgeblendete Termine fehlen in der Liste und im Kalender oben (Daria, 2026-11-14)
  const hiddenEvents = useHiddenEvents();
  const events = useMemo(() => allEvents.filter((e) => !hiddenEvents.has(e.id)), [allEvents, hiddenEvents]);
  // Abgesagte zeigt nur die Liste (durchgestrichen); für alles, was zählt, gibt es sie nicht (Maria, 2026-12-28)
  const activeEvents = useMemo(() => events.filter((e) => e.status !== 'cancelled'), [events]);
  // Gespeicherte Termine aus Schaufenstern (Daria, 2026-11-10); Änderungen und Absagen kommen hier an
  const [saved, setSaved] = useState<(ShowcaseEvent & { showcase: string; showcaseId: string })[]>([]);
  // Angehobene Karte: Die Seite scrollt nicht, damit Ziehen nach oben „später“ bedeutet (Daria, 2026-11-13)
  const [dragging, setDragging] = useState(false);
  // Nur bei echter Änderung neu rendern; jedes Loslassen ruft die Sperre auf (Daria, 2026-11-13: „flackert“)
  const draggingNow = useRef(false);
  const lockPage = useCallback((on: boolean) => {
    if (draggingNow.current === on) return;
    draggingNow.current = on;
    setDragging(on);
  }, []);
  const { currentUserId, allGroups } = useStore();
  // Gemeinsame Kalender (Maria, 2026-12-28): Einträge der Gruppen und, wo jemand es teilt, wann diese Person keine Zeit hat
  const [groupEntries, setGroupEntries] = useState<GroupEntry[]>([]);
  const [busy, setBusy] = useState<BusySlot[]>([]);
  // Kalender aus (Einstellungen › Kalender, Daria, 2026-11-10): keine Termine aus Deinen Kalendern
  const calendarOn = useCalendarEnabled();

  // Für den Kalender im Feed-Kopf melden, was die Routine zeigt
  useEffect(() => {
    // Ohne Datum auf einem Stapel gehört nicht in die Tage des Kalenders (Daria, 2026-11-30)
    const group = groupEntries.filter((e) => answerOf(e, currentUserId ?? undefined) !== 'no');
    publishRoutineData(list ? { list: list.filter((r) => !onlyOnStack(r)), events: activeEvents, saved, group } : null);
  }, [list, activeEvents, saved, groupEntries, currentUserId]);

  const reload = useCallback(() => {
    loadReminders().then(setList, () => setList(null));
    loadStacks().then(setStacks, () => setStacks(null));
    // 60 Tage (Daria, 2026-11-14: Termin am 5. Dezember fehlte), so viel liefert die Edge Function höchstens.
    // Der Kalender zeigt alle, die Liste nur die nächsten 7 Tage.
    if (calendarOn) upcomingCalendarEvents(60, { cancelled: true }).then(setEvents, () => setEvents([]));
    else setEvents([]);
    savedEvents(currentUserId).then(setSaved, () => setSaved([]));
    loadGroupEntries().then((e) => setGroupEntries(e ?? []), () => setGroupEntries([]));
    loadBusy(7).then(setBusy, () => setBusy([]));
  }, [currentUserId, calendarOn]);
  // Antwort, Erledigt oder Löschen im gemeinsamen Kalender ändern nur dessen Einträge: nicht alles neu laden, sonst ruft
  // jedes „Bin dabei“ auch die Edge Function `kalender` für 60 Tage Google-Termine (Prüfung 2026-12-28)
  const reloadGroup = useCallback(() => {
    loadGroupEntries().then((e) => setGroupEntries(e ?? []), () => setGroupEntries([]));
  }, []);
  // Neu laden, wenn man vom Anlegen oder Erledigen zurückkommt
  useFocusEffect(reload);
  // In der rechten Spalte gespeichert (Daria, 2026-11-30): Die Seite bleibt vorn, also neu laden auf Zuruf
  const version = useRoutineVersion();
  const firstVersion = useRef(version);
  useEffect(() => {
    if (version !== firstVersion.current) reload();
  }, [version, reload]);


  // Aufgeben oder abbrechen (Daria, 2026-11-13): beides beendet die Erinnerung und zählt, mit Rückfrage
  const end = useCallback((r: Reminder, how: ReminderEnd, confirm = true) => {
    // Beim Ziehen ohne Rückfrage: Die Karte hat schon gezeigt, was passiert (Daria, 2026-11-13)
    if (!confirm) {
      archiveReminder(r.id, how).then(reload);
      return;
    }
    // Termine sagt man ab (Daria, 2026-11-13); der rote Knopf heißt nie nur „Abbrechen“, das klänge nach „Dialog schließen“
    const event = kindOf(r) === 'termin' && how === 'cancelled';
    Alert.alert(
      how === 'given_up' ? t('Aufgeben?') : how === 'deleted' ? t('Löschen?') : event ? t('Termin absagen?') : t('Das hier abbrechen?'),
      how === 'given_up'
        ? t('„Ich will {want}“ verschwindet aus der Liste und zählt als aufgegeben. Was Du geschafft hast, bleibt.', { want: r.want })
        : how === 'deleted'
          ? kindOf(r) === 'termin'
            ? t('„{want}“ verschwindet aus der Liste. Im Kalender bleibt er als erledigt stehen.', { want: capitalize(r.want) })
            : t('„Ich will {want}“ verschwindet aus der Liste. Was Du erledigt hast, bleibt im Kalender.', { want: r.want })
          : event
            ? t('„{want}“ verschwindet aus der Liste und zählt als abgesagt.', { want: capitalize(r.want) })
            : t('„Ich will {want}“ verschwindet aus der Liste und zählt als abgebrochen. Was Du geschafft hast, bleibt.', { want: r.want }),
      [
        { text: t('Zurück'), style: 'cancel' },
        {
          text: how === 'given_up' ? t('Aufgeben') : how === 'deleted' ? t('Löschen') : event ? t('Absagen') : t('Ja, abbrechen'),
          style: 'destructive',
          onPress: () => archiveReminder(r.id, how).then(reload),
        },
      ],
    );
  }, [reload]);
  // Endgültig löschen (Daria, 2026-11-30: „Completely Delete, No entry in and Statistik“): immer mit Rückfrage, auch der
  // rote Knopf nennt es „Endgültig löschen“. Nicht rückgängig zu machen, daher kein Wischen dafür.
  const erase = useCallback((r: Reminder) => {
    const name = kindOf(r) === 'termin' ? capitalize(r.want) : t('Ich will {want}', { want: r.want });
    Alert.alert(
      t('Endgültig löschen?'),
      t('„{name}“ verschwindet ganz, auch aus Kalender und Statistik. Das lässt sich nicht rückgängig machen.', { name }),
      [
        { text: t('Zurück'), style: 'cancel' },
        { text: t('Endgültig löschen'), style: 'destructive', onPress: () => eraseReminder(r.id).then(reload) },
      ],
    );
  }, [reload]);
  // Gleichbleibende Funktionen, damit RoutineList (memo) beim Sperren der Seite nicht neu rendert
  // Von hier aus darf die Seite „Erledigt“ von selbst abhaken (Daria, 2026-11-30, src/data/autoCheck.ts)
  const onDone = useCallback((r: Reminder) => {
    armAutoCheck(r.id);
    router.push({ pathname: '/routine/[id]', params: { id: r.id } });
  }, [router]);
  const onEdit = useCallback((r: Reminder) => router.push({ pathname: '/routine/bearbeiten', params: { id: r.id } }), [router]);
  // Gemeinsame Einträge: antworten und abhaken ohne Rückfrage (lässt sich zurücknehmen), löschen mit Rückfrage, weil es
  // für alle in der Gruppe verschwindet
  const group = useMemo<GroupDays>(() => ({
    entries: groupEntries,
    busy,
    me: currentUserId ?? '',
    canEdit: (id: string) => {
      const g = allGroups.find((x) => x.id === id);
      return !!g && canEditCalendar(g, currentUserId);
    },
    actions: {
      onAnswer: (e, answer) => answerGroupEntry(e.id, answer).then(reloadGroup, reloadGroup),
      onDone: (e, day, done) => setGroupEntryDone(e.id, day, done).then(reloadGroup, reloadGroup),
      onEdit: (e) => router.push({ pathname: '/routine/bearbeiten', params: { eintrag: e.id } }),
      onDelete: (e) =>
        Alert.alert(t('Für alle löschen?'), t('„{want}“ verschwindet für alle in „{group}“. Alle, die dabei sind, bekommen eine Mitteilung.', { want: capitalize(e.want), group: e.groupName }), [
          { text: t('Zurück'), style: 'cancel' },
          { text: t('Für alle löschen'), style: 'destructive', onPress: () => void deleteGroupEntry(e.id).then(reloadGroup, reloadGroup) },
        ]),
    },
  }), [groupEntries, busy, currentUserId, allGroups, reloadGroup, router]);
  const onCopy = useCallback((r: Reminder) => router.push({ pathname: '/routine/new', params: { von: r.id } }), [router]);
  // Haken zurücknehmen (Daria, 2026-11-18, „Untick“): ohne Rückfrage, neu abhaken geht jederzeit
  // Die Karte springt sofort zurück, das Neuladen holt danach den echten Stand.
  const onUndo = useCallback((r: Reminder) => {
    setList((l) => l?.map((x) => (x.id === r.id ? { ...x, doneToday: false, doneThisWeek: Math.max(0, x.doneThisWeek - 1) } : x)));
    undoReminderDone(r.id).then(reload, reload);
  }, [reload]);
  // Einmal aussetzen (Daria, 2026-11-27, „Skip one“): ohne Rückfrage, ein Tippen auf „Heute ausgesetzt“ nimmt es zurück.
  // Die Karte ruht sofort; klappt das Speichern nicht, springt sie zurück und sagt es.
  const onSkip = useCallback((r: Reminder) => {
    setList((l) => l?.map((x) => (x.id === r.id ? { ...x, skippedToday: true, skippedThisWeek: (x.skippedThisWeek ?? 0) + 1 } : x)));
    skipReminderToday(r.id).then((ok) => {
      if (!ok) Alert.alert(t('Hat nicht geklappt'), t('Aussetzen ist nicht gespeichert. Das liegt bei uns, nicht an Dir.'));
      reload();
    }, reload);
  }, [reload]);
  const onUndoSkip = useCallback((r: Reminder) => {
    setList((l) => l?.map((x) => (x.id === r.id ? { ...x, skippedToday: false, skippedThisWeek: Math.max(0, (x.skippedThisWeek ?? 0) - 1) } : x)));
    undoReminderSkip(r.id).then(reload, reload);
  }, [reload]);
  // Auf morgen schieben (Daria, 2026-11-29): ohne Rückfrage wie Aussetzen. „x-mal pro Woche“ ruht sofort mit „Auf morgen
  // geschoben“, eine einmalige Aufgabe wandert auf morgen. Klappt das Speichern nicht, springt sie zurück und sagt es.
  const onPostpone = useCallback((r: Reminder) => {
    setList((l) => l?.map((x) => (x.id !== r.id ? x : r.onDate ? { ...x, onDate: localDate(addDays(1)) } : { ...x, postponedToday: true })));
    postponeReminder(r).then((ok) => {
      if (!ok) Alert.alert(t('Hat nicht geklappt'), t('Auf morgen ist nicht gespeichert. Das liegt bei uns, nicht an Dir.'));
      reload();
    }, reload);
  }, [reload]);
  const onUndoPostpone = useCallback((r: Reminder) => {
    setList((l) => l?.map((x) => (x.id === r.id ? { ...x, postponedToday: false } : x)));
    undoPostpone(r.id).then(reload, reload);
  }, [reload]);

  // Stapel (Daria, 2026-11-30). Klappt etwas nicht, sagt es ein Hinweis, und der Stand kommt neu vom Server.
  const failed = useCallback(() => Alert.alert(t('Hat nicht geklappt'), t('Der Stapel ist nicht gespeichert. Das liegt bei uns, nicht an Dir.')), []);
  const onStack = useCallback(
    async (r: Reminder) => {
      if (!stacks) return;
      const pick = await askStack(stacks, r.stackId ?? null);
      if (!pick) return;
      const id = await stackIdOf(pick);
      if (id === false || !(await moveToStack(r.id, id))) failed();
      reload();
    },
    [stacks, reload, failed],
  );
  const stackActions = useMemo(
    () => ({
      onNew: async () => {
        const name = await askStackName('Neuer Stapel', 'Anlegen');
        if (!name) return;
        if (!(await createStack(name))) failed();
        reload();
      },
      // Neue Aufgabe gleich auf diesem Stapel, ohne Datum vorgewählt
      onAdd: (s: Stack) => router.push({ pathname: '/routine/new', params: { stapel: s.id } }),
      onRename: async (s: Stack) => {
        const name = await askStackName('Stapel umbenennen', 'Speichern', s.name);
        if (!name || name === s.name) return;
        if (!(await renameStack(s.id, name))) failed();
        reload();
      },
      onDelete: (s: Stack) =>
        Alert.alert(t('Stapel löschen?'), t('„{name}“ verschwindet. Die Aufgaben darauf bleiben als einzelne Karten.', { name: s.name }), [
          { text: t('Zurück'), style: 'cancel' },
          {
            text: t('Löschen'),
            style: 'destructive',
            onPress: () => {
              deleteStack(s.id).then((ok) => {
                if (!ok) failed();
                reload();
              }, reload);
            },
          },
        ]),
    }),
    [router, reload, failed],
  );

  // Großer Knopf „Neue Erinnerung“ über der Leiste vorerst raus (Daria, 2026-11-28: „Let's de-launch this button for now
  // and store it in a separate branch“). Gesichert im Branch `archiv/neue-erinnerung-knopf`; neu anlegen geht über das
  // Plus in der Leiste und „+ Erinnerung“ am Tag.
  const rootRef = useRef<View>(null);
  // Zu einem Stapel scrollen (Daria, 2026-11-28): Lage auf dem Bildschirm messen, nicht rechnen, wie oben
  const scrollRef = useRef<ScrollView>(null);
  const offset = useRef(0);
  const scrollToView = useCallback(
    (view: View, align: 'top' | 'bottom' = 'top') => {
      view.measureInWindow((_x, y, _w, h) => {
        rootRef.current?.measureInWindow((_rx, ry, _rw, rh) => {
          if (align === 'top') {
            scrollRef.current?.scrollTo({ y: Math.max(0, offset.current + y - ry - topPad - STACK_HEAD_ROOM), animated: true });
            return;
          }
          // Unterkante über der Leiste: nur nach unten, steht sie schon frei, bleibt die Seite stehen
          const below = y + h - (ry + rh - bottomPad + space[16]);
          if (below > 0) scrollRef.current?.scrollTo({ y: offset.current + below, animated: true });
        });
      });
    },
    [topPad, bottomPad],
  );
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
    onScroll?.(e);
  };
  const empty = !!list && list.length === 0 && activeEvents.length === 0 && saved.length === 0 && !stacks?.length;
  // Nur der leere Zustand hat einen eigenen Knopf; sonst übernimmt das Plus in der Leiste
  const newShown = empty;
  useEffect(() => {
    onNewButtonShown?.(newShown);
  }, [newShown, onNewButtonShown]);
  useEffect(() => () => onNewButtonShown?.(false), [onNewButtonShown]);

  return (
    <View ref={rootRef} style={styles.screen}>
      {list === undefined ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.text.secondary} />
        </View>
      ) : list === null ? (
        <View style={[styles.content, { paddingTop: topPad }]}>
          <Notice variant="warning" message="Deine Erinnerungen laden nicht. Das liegt bei uns, nicht an Dir." />
        </View>
      ) : empty ? (
        // Scrollbar, damit „Neue Erinnerung“ auf kleinen Bildschirmen nicht hinter der Leiste liegt (Daria, 2026-11-13)
        <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[styles.centerScroll, { paddingTop: topPad, paddingBottom: bottomPad }]}>
          <KaterMessage
            title="Was willst Du Dir angewöhnen?"
            body="Sag mir, was Du vorhast. Ich erinnere Dich, ganz ohne Druck. Na gut, mit ein bisschen."
            action={<Button label="Neue Erinnerung" icon="plus" onPress={() => router.push('/routine/new')} />}
            more={calendarOn ? <Button label="Kalender verbinden" variant="ghost" onPress={() => router.push({ pathname: '/account/features', params: { abschnitt: 'kalender' } })} /> : undefined}
          />
        </ScrollView>
      ) : (
        <ScrollToView.Provider value={scrollToView}>
        <ScrollView
          ref={scrollRef}
          scrollEnabled={!dragging}
          // Sicherung: Mit dem Finger endet die Sperre immer, damit die Seite nie stehen bleibt (Daria, 2026-11-13)
          onTouchEnd={() => lockPage(false)}
          onTouchCancel={() => lockPage(false)}
          onScroll={scrolled}
          scrollEventThrottle={16}
          contentContainerStyle={[styles.content, { gap: g.block, paddingTop: topPad, paddingBottom: 0 }]}>
          <RoutineList
            list={list}
            events={events}
            saved={saved}
            onDone={onDone}
            onEnd={end}
            onErase={erase}
            onEdit={onEdit}
            onCopy={onCopy}
            onUndo={onUndo}
            onSkip={onSkip}
            onUndoSkip={onUndoSkip}
            onPostpone={onPostpone}
            onUndoPostpone={onUndoPostpone}
            onChanged={reload}
            onDragLock={lockPage}
            showCalendar={calendarInList}
            stacks={stacks}
            onStack={onStack}
            stackActions={stackActions}
            group={group}
          />
          {/* Platz unter „Neue Erinnerung“ als eigenes Element statt Polsterung: Safari ließ die Polsterung unten in
              der scrollbaren Fläche weg, der Button lag hinter der Leiste (Daria, 2026-11-13) */}
          <View style={{ height: Math.max(0, bottomPad - space[32]) }} />
        </ScrollView>
        </ScrollToView.Provider>
      )}
    </View>
  );
}

/** Platz über dem Stapel, damit der Tageskopf beim Springen zu sehen bleiben */
const STACK_HEAD_ROOM = 72;

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  center: { flex: 1, justifyContent: 'center' },
  centerScroll: { flexGrow: 1, justifyContent: 'center' },
  // Rand 16 wie die Zeile der Umschalter, damit Stapel und Schalter auf jeder Breite bündig sind (Daria, 2026-11-29)
  content: { paddingHorizontal: FEED_INSET, paddingTop: space[16], gap: space[24] },
}));
