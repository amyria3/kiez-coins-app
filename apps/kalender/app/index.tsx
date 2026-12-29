import { useCallback, useEffect, useRef, useState } from 'react';
import { retryPendingNow, useOfflinePending, useOfflineSynced } from '@kiezcoins/daten/lib/offline';
import { PendingHint } from '@kiezcoins/ui/components/PendingHint';
import { Alert, Animated, Linking, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { upcomingCalendarEvents, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { DAY_TIMES, dayRows, type DayPlan, type DayRow, type DayTimes } from '@kiezcoins/daten/data/dayRows';
import { loadDayTimes } from '@kiezcoins/daten/data/dayTimes';
import { daysFrom, gridOf } from '@kiezcoins/daten/data/gridDays';
import { answerGroupEntry, deleteGroupEntry, loadBusy, loadGroupEntries, setGroupEntryDone, type GroupEntry } from '@kiezcoins/daten/data/groupCalendar';
import type { BusySlot } from '@kiezcoins/daten/data/groupEntryDates';
import { hideEvent, useHiddenEvents } from '@kiezcoins/daten/data/hiddenEvents';
import { isoWeekday, isUndated, loadReminders, localDate, type Reminder } from '@kiezcoins/daten/data/reminders';
import { loadTravelTimes } from '@kiezcoins/daten/data/travelTimes';
import { travelKey, travelOf, type Travel } from '@kiezcoins/daten/data/travel';
import { loadSavedEvents, type SavedShowcaseEvent } from '@kiezcoins/daten/data/savedEvents';
import { onlyShown } from '@kiezcoins/daten/data/calendarSources';
import { useHiddenCalendars } from '@kiezcoins/daten/data/shownCalendars';
import { loadHabitDays, loadMonth } from '@kiezcoins/daten/data/habitDays';
import { monthDays } from '@kiezcoins/daten/data/monthStats';
import { isHabit, lastDays, type HabitDays } from '@kiezcoins/daten/data/habits';
import { endBreakToday, startBreak } from '@kiezcoins/daten/data/habitBreaks';
import { canSkip, loadDoneTimes, loadSuggestTimes, markReminderDone, moveReminder, pausesLeft, postponeReminder, skipReminderToday, undoPostpone, undoReminderDone, undoReminderSkip } from '@kiezcoins/daten/data/reminders';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { confirmEnd, confirmErase } from '@kiezcoins/routine/endConfirm';
import { resolveActions, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { STACK_MENU, SUGGESTION_MENU, habitMenu } from '@kiezcoins/ui/lib/actions';
import { askStack, askStackName, StackDialogHost } from '@kiezcoins/routine/StackDialog';
import { stackIdOf } from '@kiezcoins/routine/StackChoice';
import { createStack, deleteStack, loadStacks, moveToStack, renameStack, type Stack } from '@kiezcoins/daten/data/stacks';
import { stackShelf } from '@kiezcoins/daten/data/stackView';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { getLanguage, localeTag, t } from '@kiezcoins/sprache/texts';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { Button, HandShape } from '@kiezcoins/ui/components/Button';
import { Icon, iconEdge } from '@kiezcoins/ui/components/icons/Icon';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Text } from '@kiezcoins/ui/components/T';
import { appLook, useLook } from '@kiezcoins/ui/theme/look';
import { color, font, groundStyle, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { DESKTOP_DAY_WIDTH, DESKTOP_SIDE_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { COLUMN_AIR, GRID, PAGE_GUTTER_DESK } from '@kiezcoins/ui/components/desktopColumns';
import { DESKTOP_RAIL_ITEM, DESKTOP_RAIL_WIDTH } from '@kiezcoins/ui/components/DesktopFrame';
import { CalendarSources } from '../components/CalendarSources';
import { useRailChoice, useRailMotion } from '../lib/sideRail';
import { DayList } from '../components/DayList';
import { AskPush } from '../components/AskPush';
import { ENTRY_ASIDE_WIDTH, EntryAside, type OpenEntry } from '../components/EntryAside';
import { STACK_ASIDE_WIDTH, StackAside } from '../components/StackAside';
import { HabitList, HabitStats, MonthStats } from '../components/HabitViews';
import { StackList, type TaskDrag } from '../components/StackList';
import { TimeGrid, type MoveTarget } from '../components/TimeGrid';
import { wasOnboarded } from '../lib/onboarding';
import { reminderMenu, rowMenu } from '../lib/rowMenu';
import { FeedList } from '../components/FeedList';
import { changeSuggestStore, loadSuggestStore, type SuggestStore } from '../lib/suggestStore';
import { shownSuggestions } from '../lib/shownSuggestions';
import { setFormSuggestSource } from '../lib/formSuggest';
import { ViewSwitch, ViewSwitchClosed, useViewSwitch, type CalendarView } from '../components/ViewSwitch';

type Data = {
  list: Reminder[];
  events: CalendarEvent[];
  saved: SavedShowcaseEvent[];
  group: GroupEntry[];
  busy: BusySlot[];
  stacks: Stack[];
  habitDays: HabitDays;
  times: DayTimes;
  travel: Map<string, Travel>;
  /** Passende Zeiten (Blatt I): was das Gerät merkt und die Haken der letzten 90 Tage */
  suggest: SuggestStore;
  suggestOn: boolean;
  doneTimes: Map<string, string[]>;
};

const NO_DAYS: HabitDays = { done: new Map(), skipped: new Map() };

/** Tag (Blatt F): Startseite des Kalenders. Ohne Anmeldung geht es zum Anmelden, ohne Fragen vorher. */
export default function Today() {
  useLook();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return <Onboarded me={session.user.id} />;
}

/** Wer den Kalender auf diesem Gerät zum ersten Mal öffnet, kommt erst zu „Kalender verbinden“ (Onboarding Blatt M) */
function Onboarded({ me }: { me: string }) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    wasOnboarded(me).then(setOk);
  }, [me]);
  if (ok === null) return null;
  if (!ok) return <Redirect href="/verbinden" />;
  return <Day me={me} />;
}

function Day({ me }: { me: string }) {
  const { session } = useSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const hidden = useHiddenEvents();
  // Ausgeschaltete eigene Arten aus „Deine Kalender“ (Blatt F)
  const off = useHiddenCalendars();
  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [view, setView] = useState<CalendarView>('1');
  // Erster Tag im Raster, in Tagen ab heute; zurück nur bis heute, weil die Daten ab heute geladen werden
  const [offset, setOffset] = useState(0);
  // Höhe der Kopfleiste am Desktop: Der Name links steht auf ihrer Mittellinie
  const [barHeight, setBarHeight] = useState(0);
  // Seitenleiste am Desktop eingefahren: Icon-Leiste mit Zeichen und „+“ (Maria, 2026-12-29), das Gerät merkt es sich
  const [railed, setRailed] = useRailChoice();
  // Aus einer Mitteilung (Tagesplan): /?tag=JJJJ-MM-TT öffnet diesen Tag, solange er in den geladenen 14 Tagen liegt
  const { tag, ansicht } = useLocalSearchParams<{ tag?: string; ansicht?: string }>();
  // /feed (und /?ansicht=feed) öffnet den Feed, wie /network/feed in KiezCoins
  useEffect(() => {
    if (ansicht === 'feed') setView('feed');
  }, [ansicht]);
  useEffect(() => {
    if (!tag || !/^\d{4}-\d{2}-\d{2}$/.test(tag)) return;
    const [ty, tm, td] = tag.split('-').map(Number);
    const n = new Date();
    const diff = Math.round((new Date(ty, tm - 1, td).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 86_400_000);
    if (diff >= 0 && diff < 14) {
      setView('1');
      setOffset(diff);
    }
  }, [tag]);
  // Stats · Monat (Blatt H): ‹ › blättert durch die Monate, 0 = dieser Monat; geladen wird erst, wenn Stats offen ist
  const [month, setMonth] = useState(0);
  const [monthData, setMonthData] = useState<{ month: number; habitDays: HabitDays; tasksDone: number; events: number } | null>(null);
  useEffect(() => {
    if (view !== 'stats' || !data) return;
    let live = true;
    loadMonth(me, data.list.filter(isHabit).map((r) => r.id), monthDays(new Date(), month))
      .then((m) => live && setMonthData({ month, ...m }))
      .catch(() => live && setMonthData({ month, habitDays: NO_DAYS, tasksDone: 0, events: 0 }));
    return () => {
      live = false;
    };
  }, [view, month, data, me]);
  const monthArrows = (
    <>
      <IconButton icon="chevron-left" accessibilityLabel={t('Früher')} onPress={() => setMonth((m) => m - 1)} />
      <IconButton icon="chevron-right" accessibilityLabel={t('Später')} disabled={month === 0} onPress={() => setMonth((m) => Math.min(0, m + 1))} />
    </>
  );
  const switcher = useViewSwitch();
  // Blatt F: Nur im Tag blendet die Switch aus, in 3 Tagen, Woche, Stapel, Habits und Stats steht sie ganz über dem Kopf
  const barOpen = switcher.open || view !== '1';
  const { desktop } = useDesktop();
  const { width: windowWidth } = useWindowDimensions();
  // Stapel rechts nur, wenn die Kopfleiste daneben ganz Platz hat (wie die rechte Spalte in KiezCoins erst ab einer Breite)
  const stackRoom = windowWidth >= STACK_FROM;
  const span = view === '7' ? 7 : view === '3' ? 3 : 1;
  const themed = view === 'stapel' || view === 'habits' || view === 'stats' || view === 'feed';

  const load = useCallback(() => {
    // Abgesagte Termine mit, wie in KiezCoins: Sie stehen durchgestrichen statt zu verschwinden
    Promise.all([
      loadReminders(),
      upcomingCalendarEvents(7 + 7, { cancelled: true }).catch(() => []),
      loadSavedEvents(me).catch(() => []),
      loadGroupEntries().catch(() => []),
      loadStacks().catch(() => null),
      loadDayTimes().catch(() => DAY_TIMES),
      // Wann andere aus gemeinsamen Kalendern keine Zeit haben (Blatt F), so weit wie die Termine
      loadBusy(14).catch(() => []),
      // Fahrzeit vor Terminen (Blatt F); leer, solange die Tabelle fehlt
      loadTravelTimes(),
      loadSuggestStore(),
      loadSuggestTimes(me),
    ]).then(async ([list, events, saved, group, stacks, times, busy, travel, suggest, suggestOn]) => {
      const all = list ?? [];
      // Haken und Pausen der letzten 7 Tage für Stats; ein Fehler lässt die Reihen leer statt die Seite
      const week = lastDays(new Date());
      const [habitDays, doneTimes] = await Promise.all([
        loadHabitDays(all.filter(isHabit).map((r) => r.id), week[0], week[week.length - 1]).catch(() => NO_DAYS),
        // Wann Du Aufgaben ohne Uhrzeit sonst erledigst (Blatt I); ohne Haken schlägt der Kalender nur Lücken vor
        suggestOn ? loadDoneTimes(all.filter((r) => !r.atTime).map((r) => r.id)).catch(() => new Map<string, string[]>()) : new Map<string, string[]>(),
      ]);
      setData({ list: all, events, saved, group: group ?? [], busy, stacks: stacks ?? [], habitDays, times, travel, suggest, suggestOn, doneTimes });
    });
  }, [me]);
  // Beim Öffnen und nach dem Anlegen neu laden
  useFocusEffect(load);
  // Ohne Netz Eingetragenes ist angekommen: neu laden, damit der Stand der Datenbank dasteht
  useOfflineSynced(load);
  const pending = useOfflinePending(me);
  // Die Linie geht mit der Uhr
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const day = localDate(now);
  const shown = data ? onlyShown({ list: data.list, events: data.events.filter((e) => !hidden.has(e.id)), saved: data.saved, group: data.group, busy: data.busy, me, times: data.times }, off) : null;
  const days = daysFrom(localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)), span);
  const dayPlan = data ? planOf(data) : undefined;
  // Für den Vorschlag bei „Feste Uhrzeit“ im Formular (Blatt I)
  setFormSuggestSource(shown && data && dayPlan ? { shown, times: data.times, plan: dayPlan } : null);
  const list = shown && span === 1 && !themed ? dayRows(days[0], now, { ...shown, plan: dayPlan }) : null;
  // Für „Warum diese Zeit?“: die Vorschläge, wie sie gerade im Tag stehen
  shownSuggestions.clear();
  for (const r of list?.rows ?? []) if (r.suggestion) shownSuggestions.set(r.key, r);
  const grid = shown && span > 1 ? gridOf(days, now, shown, dayPlan) : null;
  const week = lastDays(now);
  const choose = (v: CalendarView) => {
    setView(v);
    setOffset(0);
  };
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // Am Desktop öffnet ein Eintrag rechts neben dem Kalender (Blatt G), am Handy als eigene Seite
  const [opened, setOpened] = useState<OpenEntry | null>(null);
  // Offener Eintrag rechts und zu wenig Platz für Kopfleiste und Seitenleiste: Die Seitenleiste tritt zurück, solange
  // der Eintrag offen ist (wie die rechte Spalte in KiezCoins erst ab einer Breite erscheint)
  const sideShown = !opened || windowWidth >= ASIDE_WIDTH + 2 * MAIN_PAD + BAR_WIDTH + ENTRY_ASIDE_WIDTH;
  // Eingefahren auf Wunsch oder, solange der Platz für die offene Leiste fehlt, von selbst (statt ganz zu verschwinden)
  const rail = railed || !sideShown;
  const railMotion = useRailMotion(rail, ASIDE_WIDTH, DESKTOP_RAIL_WIDTH);
  const railShown = railMotion.showRail;
  const open = (row: DayRow) => {
    // Termin aus Google (Blatt G): am Handy eigene Seite, am Desktop rechts
    if (row.source === 'event') {
      const event = data?.events.find((x) => x.id === row.id);
      if (!event) return;
      return desktop ? setOpened({ id: row.id, group: false, event, travel: data?.travel.get(travelKey('calendar', row.id)) }) : router.push(`/termin?id=${encodeURIComponent(row.id)}`);
    }
    // Eintrag eines gemeinsamen Kalenders (Blatt E): erst ansehen und antworten, „Bearbeiten“ öffnet das Formular
    if (row.source === 'group') return desktop ? setOpened({ id: row.id, group: true, view: true, day: days[0] }) : router.push(`/eintrag?id=${row.id}&tag=${days[0]}`);
    return desktop ? setOpened({ id: row.id, group: false }) : router.push(`/neu?id=${row.id}`);
  };
  // „Bearbeiten“ im Menü: gleich das Formular, auch bei gemeinsamen Einträgen
  const edit = (row: DayRow) =>
    row.source === 'group' ? (desktop ? setOpened({ id: row.id, group: true }) : router.push(`/neu?gruppe=${row.id}`)) : open(row);
  const openReminder = (r: Reminder) => (desktop ? setOpened({ id: r.id, group: false }) : router.push(`/neu?id=${r.id}`));
  // Habit geöffnet (Blatt H): Stats öffnet die Seite des Habits, „Bearbeiten“ dort das Formular
  const openHabit = (r: Reminder) => router.push(`/habit?id=${r.id}`);
  // Antippen = heute geschafft, noch einmal nimmt es zurück (wie der Haken in KiezCoins)
  const tick = (r: Reminder) =>
    (r.doneToday ? undoReminderDone(r.id) : markReminderDone(r.id))
      .then((ok) => {
        if (!ok) throw new Error();
        load();
      })
      .catch(() => Alert.alert(t('Hat nicht geklappt'), t(r.doneToday ? 'Der Haken ist noch da, das Zurücknehmen ist nicht gespeichert.' : 'Der Haken ist nicht gespeichert, der Eintrag ist noch offen.')));
  const tickRow = (row: DayRow) => {
    if (row.source === 'group')
      return setGroupEntryDone(row.id, days[0], !row.done)
        .then(load)
        .catch((e) => Alert.alert(t('Hat nicht geklappt'), errorText(e)));
    const r = data?.list.find((x) => x.id === row.id);
    if (r) tick(r);
  };
  // Menü an der Zeile (Halten, am Desktop •••): dieselben Handlungen und Rückfragen wie an den Karten in KiezCoins
  const saved = (failed: string) => (ok: boolean) => (ok ? load() : Alert.alert(t('Hat nicht geklappt'), t(failed)));
  // Am Desktop gezogen (Blatt F): neuer Tag und neue Uhrzeit, ein Ende wandert mit
  const move = (row: DayRow, to: MoveTarget) => {
    const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const minutesOf = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
    const length = row.time && row.endTime ? minutesOf(row.endTime) - minutesOf(row.time) : null;
    const until = length && length > 0 ? hhmm(Math.min(24 * 60 - 1, to.minute + length)) : null;
    void moveReminder(row.id, to.day, hhmm(to.minute), until).then(saved('Der Eintrag ist nicht verschoben.'));
  };
  // Stapel neben 3 Tagen und Woche (Desktop): Aufgabe ins Raster ziehen plant sie ein. Eingeplant bleibt sie eine
  // Aufgabe auf ihrem Stapel, mit „von … bis“ (Zeichen ○) so lang wie ihre geschätzte Dauer, sonst eine Stunde.
  const [stackShown, setStackShown] = useState(true);
  const dropAtRef = useRef<((x: number, y: number) => MoveTarget | null) | null>(null);
  const [dragging, setDragging] = useState<{ title: string; length: number; x: number; y: number; at: MoveTarget | null } | null>(null);
  const lengthOf = (r: Reminder) => r.durationMax ?? r.durationMin ?? 60;
  const plan = (r: Reminder, to: MoveTarget) => {
    const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const end = Math.min(24 * 60 - 1, to.minute + lengthOf(r));
    void moveReminder(r.id, to.day, hhmm(to.minute), hhmm(end)).then(saved('Die Aufgabe ist nicht eingeplant.'));
  };
  const landing = useRef<MoveTarget | null>(null);
  const dragTask: TaskDrag = (r, p, phase) => {
    // Beim Loslassen zählt die Stelle, die der Kasten zuletzt angezeigt hat
    if (phase === 'move') {
      landing.current = dropAtRef.current?.(p.x, p.y) ?? null;
      return setDragging({ title: r.want, length: lengthOf(r), x: p.x, y: p.y, at: landing.current });
    }
    setDragging(null);
    const at = landing.current;
    landing.current = null;
    if (phase === 'end' && at) plan(r, at);
  };
  // Passende Zeiten (Blatt I): einschieben, andere Zeit, heute nicht, warum. Gemerkt wird auf dem Gerät, nur für heute.
  const remember = (change: (s: SuggestStore) => SuggestStore) => () =>
    void changeSuggestStore(change).then((next) => (next ? load() : Alert.alert(t('Hat nicht geklappt'), t('Das Gerät konnte es nicht speichern. Der Vorschlag steht noch da.'))));
  const suggestionMenuOf = (row: DayRow): ActionItem[] => {
    const time = row.time ?? '';
    return resolveActions(
      SUGGESTION_MENU,
      {
        insertAt: remember((s) => ({ ...s, placed: { ...s.placed, [row.key]: time } })),
        // Aufgabe ohne Tag: „Aufgabe einplanen“ wie am Stapel; Habits und anderes öffnen ihr Formular
        otherTime: () => {
          const r = data?.list.find((x) => x.id === row.id);
          return r && isUndated(r) && !desktop ? router.push(`/neu?id=${row.id}&einplanen=1`) : open(row);
        },
        notToday: remember((s) => ({ ...s, notToday: [...new Set([...s.notToday, row.key])] })),
        whyTime: () => router.push(`/warum?key=${encodeURIComponent(row.key)}`),
      },
      { time },
    );
  };
  const menuOf = (row: DayRow): ActionItem[] => {
    if (row.suggestion) return suggestionMenuOf(row);
    // Eingeschoben: wieder zurück unter „Ohne Uhrzeit“ bzw. zum Vorschlag
    const unplace = data?.suggest.placed[row.key] ? resolveActions(['uninsert'], { uninsert: remember((s) => ({ ...s, placed: Object.fromEntries(Object.entries(s.placed).filter(([k]) => k !== row.key)) })) }) : [];
    return [...unplace, ...menuOfEntry(row)];
  };
  const menuOfEntry = (row: DayRow): ActionItem[] => {
    const r = row.source === 'reminder' ? data?.list.find((x) => x.id === row.id) : undefined;
    const entry = row.source === 'group' ? data?.group.find((x) => x.id === row.id) : undefined;
    const event = row.source === 'event' ? data?.events.find((x) => x.id === row.id) : undefined;
    // Ohne die Gruppen im Konto des Kalenders: eintragen darf sicher, wer den Eintrag angelegt hat
    const ids = rowMenu(row, { reminder: r, canEditGroup: !!entry && entry.createdBy === me });
    const end = (how: 'cancelled' | 'given_up' | 'deleted') => () => r && confirmEnd(r, how, saved('Das ist nicht gespeichert, der Eintrag ist noch da.'));
    return resolveActions(ids, {
      edit: () => edit(row),
      copy: r ? () => router.push(`/neu?von=${r.id}`) : undefined,
      undo: row.done ? () => tickRow(row) : undefined,
      // Zurück auf heute ohne Meldung wie in KiezCoins: Das Neuladen zeigt den echten Stand
      undoPostpone: r ? () => void undoPostpone(r.id).then(load, load) : undefined,
      tomorrow: r ? () => void postponeReminder(r).then(saved('Auf morgen ist nicht gespeichert. Das liegt bei uns, nicht an Dir.')) : undefined,
      cancel: end('cancelled'),
      abort: end('cancelled'),
      giveUp: end('given_up'),
      delete: entry
        ? () =>
            Alert.alert(t('Für alle löschen?'), t('„{want}“ verschwindet für alle in „{group}“. Alle, die dabei sind, bekommen eine Mitteilung.', { want: capitalize(entry.want), group: entry.groupName }), [
              { text: t('Zurück'), style: 'cancel' },
              { text: t('Für alle löschen'), style: 'destructive', onPress: () => void deleteGroupEntry(entry.id).then(load, (e) => Alert.alert(t('Hat nicht geklappt'), errorText(e))) },
            ])
        : end('deleted'),
      erase: r ? () => confirmErase(r, saved('Das ist nicht gespeichert, der Eintrag ist noch da.')) : undefined,
      hide: event ? () => hideEvent(event) : undefined,
    });
  };
  // Menü am Habit (Blatt H): Pausentag gilt für dieses Habit; krank, Reise und Besuch für alle Habits (Maria,
  // 2026-12-29), grau, zählen nicht als verpasst und verbrauchen keinen Pausentag. Reise und Besuch fragen nach dem Ende.
  const pause = (r: Reminder) => () => void skipReminderToday(r.id).then(saved('Die Pause ist nicht gespeichert, das Habit ist noch offen.'));
  const pauses = pausesLeft(data?.list ?? []);
  const habitMenuOf = (r: Reminder): ActionItem[] =>
    resolveActions(habitMenu({ doneToday: r.doneToday, pausedToday: !!r.skippedToday, onBreak: !!r.breakToday, canPause: canSkip(r, pauses) }), {
      done: () => tick(r),
      undo: () => tick(r),
      sick: () => void startBreak('sick', localDate(), localDate()).then(saved('Krank ist nicht gespeichert, Deine Habits sind noch offen.')),
      travel: () => router.push('/pause?grund=travel'),
      plans: () => router.push('/pause?grund=plans'),
      endBreak: () => void endBreakToday(localDate()).then(saved('Die Pause läuft noch, das Beenden ist nicht gespeichert.')),
      // Ein Vorrat für alle Habits der Woche, „noch 2“ steht grau im Eintrag (Blatt H)
      pauseDay: { onPress: pause(r), detail: t('noch {n}', { n: String(pauses) }) },
      undoPause: () => void undoReminderSkip(r.id).then(saved('Die Pause ist noch da, das Zurücknehmen ist nicht gespeichert.')),
      // Brücke, bis der Feed im Kalender ist: Erstellen-Blatt von KiezCoins mit dem Habit. Dieselbe Adresse öffnet am
      // Handy die KiezCoins-App, wenn sie installiert ist, sonst den Browser.
      postPublic: () => void Linking.openURL(`https://app.kiezcoins.de/network/feed?erstellen=1&habit=${encodeURIComponent(r.id)}`),
      edit: () => openReminder(r),
    });
  // Stapel (Blatt F) wie in KiezCoins: Karte halten bzw. ••• öffnet dasselbe Menü wie im Tag, dazu Stapel wählen
  const changeStack = (r: Reminder) => async () => {
    const pick = await askStack(data?.stacks ?? [], r.stackId ?? null);
    if (!pick) return;
    const id = await stackIdOf(pick);
    if (id === false || !(await moveToStack(r.id, id))) return Alert.alert(t('Hat nicht geklappt'), t('Der Stapel ist nicht gespeichert.'));
    load();
  };
  const reminderMenuOf = (r: Reminder): ActionItem[] => {
    const end = (how: 'cancelled' | 'given_up' | 'deleted') => () => confirmEnd(r, how, saved('Das ist nicht gespeichert, der Eintrag ist noch da.'));
    return resolveActions(reminderMenu(r, now), {
      edit: () => openReminder(r),
      copy: () => router.push(`/neu?von=${r.id}`),
      // Am Handy das Formular mit Tag und Uhrzeit; am Desktop zieht man die Aufgabe ins Raster oder öffnet sie rechts
      schedule: () => (desktop ? openReminder(r) : router.push(`/neu?id=${r.id}&einplanen=1`)),
      putOnStack: changeStack(r),
      changeStack: changeStack(r),
      undo: r.doneToday ? () => tick(r) : undefined,
      undoPostpone: () => void undoPostpone(r.id).then(load, load),
      tomorrow: () => void postponeReminder(r).then(saved('Auf morgen ist nicht gespeichert. Das liegt bei uns, nicht an Dir.')),
      cancel: end('cancelled'),
      abort: end('cancelled'),
      giveUp: end('given_up'),
      delete: end('deleted'),
      erase: () => confirmErase(r, saved('Das ist nicht gespeichert, der Eintrag ist noch da.')),
    });
  };
  const newStack = async () => {
    const name = await askStackName('Neuer Stapel', 'Anlegen');
    if (!name) return;
    if (!(await createStack(name))) return Alert.alert(t('Hat nicht geklappt'), t('Der Stapel ist nicht angelegt.'));
    load();
  };
  const stackMenuOf = (s: Stack): ActionItem[] =>
    resolveActions(STACK_MENU, {
      addTask: () => router.push(`/neu?stapel=${s.id}`),
      rename: async () => {
        const name = await askStackName('Stapel umbenennen', 'Speichern', s.name);
        if (name && name !== s.name) void renameStack(s.id, name).then(saved('Der neue Name ist nicht gespeichert.'));
      },
      delete: () =>
        Alert.alert(t('Stapel löschen?'), t('„{name}“ verschwindet. Die Aufgaben darauf bleiben als einzelne Karten.', { name: s.name }), [
          { text: t('Zurück'), style: 'cancel' },
          { text: t('Löschen'), style: 'destructive', onPress: () => void deleteStack(s.id).then(saved('Der Stapel ist noch da.')) },
        ]),
    });
  const join = (row: DayRow) =>
    answerGroupEntry(row.id, 'yes')
      .then(load)
      .catch((e) => Alert.alert(t('Hat nicht geklappt'), errorText(e)));

  const newLabel = view === 'stapel' ? 'Neue Aufgabe' : view === 'habits' || view === 'stats' ? 'Neues Habit' : view === 'feed' ? 'Neuer Post' : 'Neuer Termin';
  // Im Feed legt der Knopf einen Post an (Blatt H, Seite „Neuer Post“), sonst einen Termin, eine Aufgabe oder ein Habit
  const create = () => router.push(view === 'feed' ? '/post' : '/neu');
  return (
    <View style={[styles.page, desktop && styles.pageDesktop]}>
      {/* Desktop (Blatt F unten): links Name, Kopf-Aktion und Deine Kalender, rechts der Kalender */}
      {desktop ? (
        <Animated.View style={[styles.aside, { width: railMotion.width }]}>
          <Animated.View style={[styles.asideFade, { opacity: railMotion.fade }]}>
            <ScrollView style={railShown ? undefined : styles.asideScroll} contentContainerStyle={[railShown ? styles.railContent : styles.asideContent, { paddingTop: insets.top + ROW_ONE }]}>
              {/* Name auf der Mittellinie der Kopfleiste rechts, „Neuer Termin“ auf der Höhe des Titels: eine Oberkante */}
              <View style={[styles.brandRow, barHeight ? { height: barHeight } : null]}>
                {railShown ? (
                  <IconButton icon="sidebar" iconSize={SIDEBAR_SIZE} accessibilityLabel={t('Deine Kalender ausfahren')} onPress={() => setRailed(false)} />
                ) : (
                  <>
                    <Text noTranslate style={styles.brand}>
                      <Text noTranslate style={styles.brandStrong}>
                        KiezCoins
                      </Text>{' '}
                      Calendar
                    </Text>
                    <IconButton style={styles.closeNear} icon="close" iconSize={CLOSE_SIZE} accessibilityLabel={t('Deine Kalender einfahren')} onPress={() => setRailed(true)} />
                  </>
                )}
              </View>
              <View style={styles.asideButton}>
                {railShown ? <RailCreate label={newLabel} onPress={create} /> : <Button label={newLabel} icon="plus" onPress={create} />}
              </View>
              {/* Eingefahren nur Menü-Icon und Plus (Maria, 2026-12-29: „hier nichts zeigen außer dem Plus“) */}
              {railShown ? null : <CalendarSources me={me} compact onChange={load} />}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      ) : null}
      <View style={styles.main}>
        <ScrollView
          contentContainerStyle={[
            desktop ? styles.deskContent : [styles.content, span > 1 && styles.contentWide],
            { paddingTop: insets.top + (desktop ? ROW_ONE : space[24]), paddingBottom: insets.bottom + (desktop || view === 'stats' ? space[32] : size.control + space[48]) },
          ]}
        >
          {desktop ? (
            /* Desktop (Blatt F): oben links Blättern und „Heute“, rechts Switch und Dein Konto; darunter der Titel */
            <View style={styles.deskBar} onLayout={(e) => setBarHeight(Math.round(e.nativeEvent.layout.height) - GRID)}>
              {themed ? (
                view === 'stats' ? <View style={[styles.arrows, styles.firstArrow]}>{monthArrows}</View> : null
              ) : (
                <>
                  <IconButton style={styles.firstArrow} icon="chevron-left" accessibilityLabel={t('Früher')} disabled={offset === 0} onPress={() => setOffset((o) => Math.max(0, o - span))} />
                  <IconButton icon="chevron-right" accessibilityLabel={t('Später')} disabled={offset + span >= 14} onPress={() => setOffset((o) => Math.min(14 - span, o + span))} />
                  <Text style={styles.today} accessibilityRole="button" onPress={() => setOffset(0)}>
                    Heute
                  </Text>
                </>
              )}
              <View style={styles.deskBarGap} />
              {span > 1 && !themed && !stackShown && !opened && stackRoom ? (
                <Text style={styles.today} accessibilityRole="button" onPress={() => setStackShown(true)}>
                  Stapel daneben
                </Text>
              ) : null}
              <ViewSwitch view={view} onChange={choose} touch={switcher.touch} />
              {/* Profilkreis heißt in beiden Apps „Dein Konto“ */}
              <IconButton icon="profile-circle" accessibilityLabel={t('Dein Konto')} onPress={() => router.push('/konto')} />
            </View>
          ) : barOpen ? (
            <View style={styles.switch}>
              <ViewSwitch view={view} onChange={choose} touch={switcher.touch} />
            </View>
          ) : null}
          <View style={desktop ? [styles.deskInner, (span > 1 && !themed) || opened ? styles.deskInnerWide : null] : undefined}>
            <View style={styles.head}>
              <View style={styles.heading}>
                {themed ? (
                  <>
                    <Text style={styles.title}>{view === 'stapel' ? 'Stapel' : view === 'habits' ? 'Habits' : view === 'feed' ? 'Feed' : 'Stats'}</Text>
                    {view === 'stats' ? (
                      <Text noTranslate style={styles.date}>
                        {monthLabel(now, month)}
                      </Text>
                    ) : null}
                  </>
                ) : span === 1 ? (
                  <>
                    <Text style={styles.title}>{offset === 0 ? 'Heute' : offset === 1 ? 'Morgen' : 'Tag'}</Text>
                    <Text noTranslate style={styles.date}>
                      {dateLabel(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))}
                    </Text>
                  </>
                ) : (
                  <Text noTranslate style={styles.title}>
                    {desktop ? rangeLong(days) : rangeLabel(days)}
                  </Text>
                )}
              </View>
              {/* Im Tag nur, wenn eine Mitteilung einen anderen Tag geöffnet hat: der Weg zurück nach heute */}
              {span === 1 && !themed && offset > 0 ? <IconButton icon="chevron-left" accessibilityLabel={t('Zurück zu heute')} onPress={() => setOffset(0)} /> : null}
              {view === 'stats' && !desktop ? monthArrows : null}
              {span > 1 && !desktop ? (
                <>
                  <IconButton style={styles.firstArrow} icon="chevron-left" accessibilityLabel={t('Früher')} disabled={offset === 0} onPress={() => setOffset((o) => Math.max(0, o - span))} />
                  <IconButton icon="chevron-right" accessibilityLabel={t('Später')} disabled={offset + span >= 14} onPress={() => setOffset((o) => o + span)} />
                </>
              ) : null}
              {desktop ? null : (
                <>
                  {barOpen ? null : <ViewSwitchClosed view={view} onOpen={switcher.touch} />}
                  {/* Profilkreis heißt in beiden Apps „Dein Konto“, oben rechts in jeder Ansicht */}
                  <IconButton icon="profile-circle" accessibilityLabel={t('Dein Konto')} onPress={() => router.push('/konto')} />
                </>
              )}
            </View>
            {/* Wartet etwas auf Netz: eine leise Zeile dicht unter dem Titel, mit Luft zur Liste. Am Handy ist der Kopf so hoch
                wie der Profilkreis, darum rückt sie dort weiter hoch. */}
            <PendingHint count={pending} onPress={() => void retryPendingNow()} style={desktop ? styles.pendingDesk : styles.pending} />
            {view === 'feed' ? (
              <FeedList me={me} />
            ) : themed ? (
              shown && data ? (
                view === 'stapel' ? (
                  <>
                    <StackList shelf={stackShelf(data.list, data.stacks, now)} now={now} onOpen={openReminder} onTick={tick} menuOf={reminderMenuOf} stackMenuOf={stackMenuOf} desktop={desktop} />
                    {/* „Neuer Stapel“ als letzte Zeile unter den Stapeln, gebaut wie „Kalender teilen“: „+“ und leiser Text
                        (Maria, 2026-12-29: „"Neue Stapel" sollten nicht neben dem Avatar stehen“). Vorher rechts neben
                        dem Titel, am Handy direkt neben dem Profilkreis. */}
                    <Pressable style={({ pressed }) => [styles.newStack, pressed && styles.pressed]} accessibilityRole="button" onPress={() => void newStack()}>
                      <View style={styles.newStackSign}>
                        <Text style={styles.newStackText}>+</Text>
                      </View>
                      <Text style={[styles.newStackText, styles.newStackLabel]}>Neuer Stapel</Text>
                    </Pressable>
                  </>
                ) : view === 'habits' ? (
                  <HabitList list={data.list} now={now} onTick={tick} onOpen={(r) => router.push(`/habit?id=${r.id}&von=habits`)} menuOf={habitMenuOf} desktop={desktop} />
                ) : (
                  <MonthStats
                    habits={data.list.filter(isHabit)}
                    days={monthDays(now, month)}
                    month={monthData?.month === month ? monthData : null}
                    now={now}
                    onOpen={openHabit}
                    week={month === 0 ? <HabitStats habits={data.list.filter(isHabit)} days={week} data={data.habitDays} now={now} onOpen={openHabit} /> : null}
                  />
                )
              ) : null
            ) : span === 1 ? (
              <View style={styles.list}>
                {list && list.rows.length === 0 ? <Text style={styles.empty}>{offset === 0 ? (
                      <>
                        {t('Für heute steht nichts im Kalender.')}{' '}
                        <Text style={styles.emptyLink} accessibilityRole="link" onPress={() => router.push('/konto')}>
                          Kalender verbinden
                        </Text>
                      </>
                    ) : (
                      'An diesem Tag steht nichts im Kalender.'
                    )}</Text> : null}
                {list ? <DayList rows={list.rows} nowAt={list.nowAt} section={list.section} now={clock} onOpen={open} onJoin={join} onTick={offset === 0 ? tickRow : undefined} menuOf={menuOf} desktop={desktop} travel={data?.travel} openedId={desktop ? opened?.id : undefined} /> : null}
              </View>
            ) : grid ? (
              <TimeGrid grid={grid} today={day} compact={span === 7 && !desktop} wide={desktop} onOpen={open} onMove={move} travel={data?.travel} dropAtRef={dropAtRef} preview={dragging?.at ? { ...dragging.at, length: dragging.length, title: dragging.title } : null} />
            ) : null}
          </View>
        </ScrollView>
        {/* Fragen nach Name und Stapel (Neuer Stapel, Umbenennen, Stapel wechseln), dieselben Dialoge wie in KiezCoins */}
        <StackDialogHost />
        {/* Krabbe fragt nach Mitteilungen (Blatt M), nur am Handy */}
        {desktop ? null : <AskPush userId={me} />}
        {/* Die Kopf-Aktion nennt, was angelegt wird (Blatt H); am Desktop steht sie in der linken Spalte */}
        {/* Stats hat im Entwurf keinen Knopf (Blatt H); der Grund unter dem Knopf deckt die Liste ab */}
        {desktop || view === 'stats' ? null : (
          <View style={[styles.bottom, groundStyle, { paddingBottom: insets.bottom + space[16] }]}>
            <View style={styles.bottomInner}>
              <Button label={newLabel} icon="plus" onPress={create} />
            </View>
          </View>
        )}
      </View>
      {desktop && opened ? (
        <EntryAside
          barHeight={barHeight}
          myEmail={session?.user.email}
          entry={opened}
          groupEntry={opened.view ? data?.group.find((x) => x.id === opened.id) : undefined}
          me={me}
          onEdit={() => setOpened({ id: opened.id, group: true })}
          onChanged={load}
          onClose={() => setOpened(null)}
          onSaved={() => {
            setOpened(null);
            load();
          }}
        />
      ) : desktop && span > 1 && !themed && stackShown && stackRoom && data ? (
        <StackAside onHide={() => setStackShown(false)} barHeight={barHeight}>
          <StackList shelf={stackShelf(data.list, data.stacks, now)} now={now} onOpen={openReminder} onTick={tick} menuOf={reminderMenuOf} stackMenuOf={stackMenuOf} desktop onDrag={dragTask} />
        </StackAside>
      ) : null}
      {/* Außerhalb des Rasters folgt die gezogene Aufgabe dem Zeiger; darüber rastet sie in der Spalte ein */}
      {dragging && !dragging.at ? (
        <View pointerEvents="none" style={[styles.ghost, { left: dragging.x + 12, top: dragging.y + 8 }]}>
          <Text noTranslate numberOfLines={1} style={styles.ghostTitle}>
            {capitalize(dragging.title)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** „Dezember“, in einem anderen Jahr „Dezember 2025“ */
function monthLabel(now: Date, offset: number): string {
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return new Intl.DateTimeFormat(localeTag(), d.getFullYear() === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }).format(d);
}

/** „28.–30.12.“, über den Monat „28.12.–3.1.“ */
function rangeLabel(days: string[]): string {
  const [, m1, d1] = days[0].split('-').map(Number);
  const [, m2, d2] = days[days.length - 1].split('-').map(Number);
  return m1 === m2 ? `${d1}.–${d2}.${m2}.` : `${d1}.${m1}.–${d2}.${m2}.`;
}

/** Am Desktop ausgeschrieben wie im Entwurf: „28. Dezember – 3. Januar“ */
function rangeLong(days: string[]): string {
  const f = new Intl.DateTimeFormat(localeTag(), { day: 'numeric', month: 'long' });
  const at = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return f.format(new Date(y, m - 1, dd));
  };
  return `${at(days[0])} – ${at(days[days.length - 1])}`;
}

/** „Mo. 28.12.“; der Tag kurz wie überall in der App (`weekdayShort`) */
function dateLabel(d: Date): string {
  const short = weekdayShort(isoWeekday(d));
  const weekday = getLanguage() === 'de' ? `${short}.` : short;
  const date = new Intl.DateTimeFormat(localeTag(), { day: '2-digit', month: '2-digit' }).format(d);
  return `${weekday} ${date}`;
}

const LIST_WIDTH = DESKTOP_DAY_WIDTH + 2 * space[16];
/**
 * Desktop-Raster aus dem Paket (`desktopColumns.ts`, wie `DesktopFrame`; Maria, 2026-12-29: „Linke Spalte: rechts und
 * links padding sehr klein … Was ist mit den Layout-Vorlagen, die wir schon haben?“). Zeile 1: 28 Rand bis zur
 * Kopfleiste, darunter 48 bis Zeile 2 (Titel, „Neuer Termin“). Seitenleiste 336 wie in KiezCoins, Luft links und rechts
 * gespiegelt (Daria, 2026-11-29: „luft ganz links und luft ganz rechts spiegeln“; Maria, 2026-12-29: „die linke Spalte
 * ist überhaupt nicht zentriert“): 48 zum Fenster wie 48 zur Linie. Vorher rechts 40, weil der Ausgleich für den
 * Hover-Rahmen der KiezCoins-Einträge nur rechts abgezogen war.
 * Die Mitte hat 24 Luft + 24 Seitenrand bis zu den Linien und 48 bis zum Fensterrand.
 */
const ROW_ONE = space[24] + space[4];
const ASIDE_WIDTH = DESKTOP_SIDE_WIDTH;
export const ASIDE_PAD_LEFT = GRID;
export const ASIDE_PAD_RIGHT = ASIDE_PAD_LEFT;
const MAIN_PAD = COLUMN_AIR + PAGE_GUTTER_DESK;
/** Kopfleiste ohne Kürzen: Pfeile, „Heute“, Switch und Profilkreis (gemessen 29.12.2026) */
const BAR_WIDTH = 648;
const STACK_FROM = ASIDE_WIDTH + 2 * MAIN_PAD + BAR_WIDTH + STACK_ASIDE_WIDTH;
/**
 * Ausfahren: Icon `sidebar` (Fenster mit Leiste, gezeichnet 29.12.2026 nach Icon-Regelwerk), offen unser x (Maria,
 * 2026-12-29: „Dieses Icon zeigen, wenn die linke Leiste zugeklappt ist, sonst x zeigen“). Größen als Paar ausgewogen:
 * x 24, Leiste 16 (Blatt icons-kiez/2026-12-29_seitenleiste).
 */
const SIDEBAR_SIZE = 16;
const CLOSE_SIZE = 24;
/** Luft zwischen Namen und x (Maria, 2026-12-29: „Padding deutlich kleiner“) */
const CLOSE_AIR = space[24];
/**
 * Knopf in der eingefahrenen Leiste: glatte Looks rund (so breit wie hoch), Kiez-Look in der kürzesten handgezeichneten
 * Form, deren Enden sich noch nicht berühren. Höhe wie ein Eintrag der Icon-Leiste, mittig in ihr.
 */
const railButton = () => (appLook.handDrawn ? 68 : DESKTOP_RAIL_ITEM);

/** „Neuer Termin“ in der eingefahrenen Seitenleiste: dieselbe Form und Farbe, nur das Plus */
function RailCreate({ label, onPress }: { label: string; onPress: () => void }) {
  const w = railButton();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} style={({ pressed }) => [styles.railCreate, { width: w }, pressed && { opacity: 0.6 }]}>
      <HandShape w={w} h={DESKTOP_RAIL_ITEM} fill={color.accent.primary} line={color.accent.primaryLine} />
      {/* In einer eigenen Fläche, sonst liegt die absolut gesetzte Form im Browser über dem Plus */}
      <View>
        <Icon name="plus" size={22} color={color.text.onAccent} />
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1 },
    // Desktop: Kopfleiste so breit wie das Raster, darunter Liste schmal oder Raster breit, beide an der linken Kante
    deskContent: { paddingHorizontal: MAIN_PAD, width: '100%', maxWidth: 1100 + 2 * MAIN_PAD },
    deskBar: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingBottom: GRID },
    deskBarGap: { flex: 1 },
    // Zeichen des ersten Pfeils an der Kante von Titel und Liste, die Tippfläche ragt in den Rand (Blatt F)
    firstArrow: { marginLeft: -space[16] },
    arrows: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
    // Gezogene Aufgabe: Kasten wie im Raster, gestrichelt wie ein Vorschlag
    ghost: {
      position: 'absolute',
      zIndex: 20,
      maxWidth: 220,
      paddingHorizontal: space[8],
      paddingVertical: space[4],
      borderRadius: 6,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: color.text.primary,
      backgroundColor: color.bg.surface,
    },
    ghostTitle: { ...text.small, color: color.text.primary },
    today: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingHorizontal: space[8], paddingVertical: space[12] },
    // Raster (Maria, 2026-12-29: „kein sauberes Grid“; Blatt F Desktop): Titel und Liste stehen an der linken Kante der
    // Kopfleiste, unter den Pfeilen, nicht mittig im freien Raum
    deskInner: { width: '100%', maxWidth: LIST_WIDTH - 2 * space[16], alignSelf: 'flex-start' },
    // Mit offenem Eintrag rechts füllt die Liste ihre Spalte bis zur rechten Kante der Kopfleiste (Blatt G, Desktop)
    deskInnerWide: { maxWidth: 1100 },
    pageDesktop: { flexDirection: 'row' },
    main: { flex: 1, minWidth: 0 },
    // Linke Spalte am Desktop (Blatt F): fest breit, Trennlinie 1 Punkt wie im Entwurf (`.side`, border-right 1px)
    aside: { width: ASIDE_WIDTH, flexGrow: 0, overflow: 'hidden', borderRightWidth: 1, borderRightColor: color.line.hairline },
    // Breite im Übergang (useRailMotion): offen ASIDE_WIDTH, eingefahren die Icon-Leiste der Vorlage (DesktopFrame im
    // Paket: 96 breit, Einträge 48, mittig)
    asideFade: { flex: 1 },
    railContent: { alignItems: 'center', paddingBottom: space[32], gap: space[32] },
    asideScroll: { width: ASIDE_WIDTH, flexGrow: 0 },
    asideContent: { paddingLeft: ASIDE_PAD_LEFT, paddingRight: ASIDE_PAD_RIGHT, paddingBottom: space[32], gap: space[32] },
    brand: { ...text.body, color: color.text.primary },
    brandStrong: { fontFamily: font.semiBold },
    // Name und x als Gruppe auf der Mittelachse der Spalte (Maria, 2026-12-29: „flex-row mit Appnamen und x steht nicht
    // zentriert“); gemessen wird die Zeichnung des x, seine Tippfläche ragt rechts hinaus (closeNear)
    brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    // Zeichen an der Kante von Name und Zeichen, die Tippfläche ragt in den Rand (wie der erste Pfeil rechts)
    // Offen: unser x (Maria, 2026-12-29: „Dieses Icon zeigen, wenn die linke Leiste zugeklappt ist, sonst x zeigen“),
    // hinter dem Namen („Padding deutlich kleiner“, dann „mehr padding“): 24 Luft bis zum Zeichen, die Tippfläche ragt in die Luft
    closeNear: { marginLeft: CLOSE_AIR - iconEdge('close', CLOSE_SIZE).left, marginRight: -iconEdge('close', CLOSE_SIZE).right },
    // Auf derselben Mittellinie wie „Neuer Termin“ (52 hoch): halber Unterschied oben
    railCreate: { marginTop: (size.control - DESKTOP_RAIL_ITEM) / 2, height: DESKTOP_RAIL_ITEM, alignItems: 'center', justifyContent: 'center' },
    // Abstand zum Namen wie unter der Kopfleiste rechts (48, Zeile 2): Knopf und Titel beginnen auf einer Höhe
    // Knopf füllt die Spalte zwischen den gleichen Rändern 48, wie die Zeilen darunter (Schalter rechts an derselben Kante)
    asideButton: { alignItems: 'stretch', marginTop: GRID - space[32] },
    // Tag, Stapel, Habits und Stats so breit wie der Tag in der Routine von KiezCoins (DESKTOP_DAY_WIDTH, Maria
    // 2026-12-21), samt 16 Rand je Seite. Vorher 680: Am Desktop standen Name und Kästchen zu weit auseinander
    // (Maria, 2026-12-29: „unnötig breit“).
    content: { paddingHorizontal: space[16], width: '100%', maxWidth: LIST_WIDTH, alignSelf: 'center' },
    // Raster am Desktop breiter, die Liste bleibt lesbar schmal
    contentWide: { maxWidth: 1100 },
    switch: { paddingBottom: space[16], maxWidth: LIST_WIDTH },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingBottom: space[16] },
    pending: { marginTop: -space[12] },
    pendingDesk: { marginTop: -space[8] },
    heading: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: space[8] },
    title: { ...text.headline, color: color.text.primary },
    date: { ...text.body, color: color.text.secondary },
    list: { borderTopWidth: 1, borderTopColor: color.line.hairline, borderBottomWidth: 1, borderBottomColor: color.line.hairline },
    empty: { ...text.body, color: color.text.secondary, paddingVertical: space[16] },
    emptyLink: { textDecorationLine: 'underline', color: color.text.primary },
    // Wie „Kalender teilen“ in der Seitenleiste (CalendarSources `share`)
    newStack: { flexDirection: 'row', alignItems: 'center', paddingVertical: space[16], alignSelf: 'flex-start' },
    // „+“ mittig in der Spalte der Zeichen, der Text an der Kante der Aufgaben (StackList `signCol` 18, `body` 12)
    newStackSign: { width: 18, alignItems: 'center' },
    newStackLabel: { marginLeft: space[12] },
    newStackText: { ...text.caption, color: color.text.secondary },
    pressed: { opacity: 0.6 },
    // Absolut gesetzt wirkt `alignSelf` nicht: die Leiste geht über die ganze Breite, der Knopf steht mittig darin
    bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: space[12], paddingHorizontal: space[16], alignItems: 'center', backgroundColor: color.bg.screen },
    bottomInner: { width: '100%', maxWidth: LIST_WIDTH },
  }),
);

/**
 * Passende Zeiten für den Tag (Blatt I): der Schalter, heute Eingeschobenes und Abgelehntes, Einträge ohne Vorschläge,
 * die Haken ab „Gelerntes löschen“ und die Fahrzeit vor Terminen.
 */
function planOf(data: Data): DayPlan {
  const s = data.suggest;
  const since = s.learnedFrom;
  const history = since ? new Map([...data.doneTimes].map(([id, all]) => [id, all.filter((at) => localDate(new Date(at)) >= since)])) : data.doneTimes;
  const never = new Set(data.list.filter((r) => r.noSuggest).map((r) => `r:${r.id}`));
  return {
    on: data.suggestOn,
    history,
    placed: s.placed,
    skip: new Set([...s.notToday, ...never]),
    travel: (row) => travelOf(row, data.travel)?.minutes,
  };
}
