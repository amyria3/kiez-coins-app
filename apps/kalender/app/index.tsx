import { useCallback, useEffect, useRef, useState } from 'react';
import { retryPendingNow, useOfflinePending, useOfflineSynced } from '@kiezcoins/daten/lib/offline';
import { PendingHint } from '@kiezcoins/ui/components/PendingHint';
import { soloSegmentWidth } from '@kiezcoins/ui/components/Segments';
import { Alert, Animated, BackHandler, Easing, Linking, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GROW_MS, GrowCell } from '@kiezcoins/ui/components/GrowCell';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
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
import { retryReestimate } from '@kiezcoins/daten/data/reestimate';
import { loadTravelTimes, onTravelSaved } from '@kiezcoins/daten/data/travelTimes';
import { travelKey, travelOf, type Travel } from '@kiezcoins/daten/data/travel';
import { loadSavedEvents, type SavedShowcaseEvent } from '@kiezcoins/daten/data/savedEvents';
import { onlyShown } from '@kiezcoins/daten/data/calendarSources';
import { useHiddenCalendars } from '@kiezcoins/daten/data/shownCalendars';
import { takeDayAfterSave } from '../lib/dayAfterSave';
import { loadHabitDays, loadMonth } from '@kiezcoins/daten/data/habitDays';
import { monthDays } from '@kiezcoins/daten/data/monthStats';
import { habitsToTick, isHabit, lastDays, type HabitDays } from '@kiezcoins/daten/data/habits';
import { endBreakToday, startBreak } from '@kiezcoins/daten/data/habitBreaks';
import { archiveReminder, canPostpone, canSkip, loadDoneTimes, loadSuggestTimes, markReminderDone, moveReminder, pausesLeft, postponeReminder, restoreReminder, setReminderDate, skipReminderToday, undoPostpone, undoReminderDone, undoReminderSkip } from '@kiezcoins/daten/data/reminders';
import { capitalize, kindOf } from '@kiezcoins/daten/data/reminderDates';
import { confirmEnd, confirmErase } from '@kiezcoins/routine/endConfirm';
import { resolveActions, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { STACK_MENU, SUGGESTION_MENU, habitMenu } from '@kiezcoins/ui/lib/actions';
import { DragLock } from '@kiezcoins/ui/lib/liftDrag';
import { useMouse } from '@kiezcoins/ui/lib/mouse';
import { askStack, askStackName, StackDialogHost } from '@kiezcoins/routine/StackDialog';
import { stackIdOf } from '@kiezcoins/routine/StackChoice';
import { createStack, deleteStack, deleteStackWithTasks, restoreStackWithTasks, loadStacks, moveToStack, renameStack, type Stack } from '@kiezcoins/daten/data/stacks';
import { clockOf, minutesOf } from '@kiezcoins/daten/data/suggestTimes';
import { stackShelf } from '@kiezcoins/daten/data/stackView';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { getLanguage, localeTag, t } from '@kiezcoins/sprache/texts';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { Button } from '@kiezcoins/ui/components/Button';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';
import { appLook, useLook } from '@kiezcoins/ui/theme/look';
import { color, font, groundStyle, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { DESKTOP_DAY_WIDTH, DESKTOP_SIDE_WIDTH, DESKTOP_SWITCH_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { GRID } from '@kiezcoins/ui/components/desktopColumns';
import { CALENDAR_MAIN_MAX, CALENDAR_MAIN_PAD, CALENDAR_ROW_ONE, CalendarFrame } from '@kiezcoins/ui/components/CalendarFrame';
import { DesktopSide, useRailChoice } from '@kiezcoins/ui/components/DesktopSide';
import { useEdgeSwipeBack } from '@kiezcoins/ui/lib/edgeSwipe';
import { CalendarSources } from '../components/CalendarSources';
import { laterSuggestions } from '@kiezcoins/daten/data/laterSuggest';
import { DayList, type Place, type Yielded } from '../components/DayList';
import { TickReveal } from '../components/TickPop';
import type { LeftHow, PickItem, Selection } from '../components/Pick';
import { AskPush } from '../components/AskPush';
import { AskStart } from '../components/AskStart';
import { ENTRY_ASIDE_WIDTH, EntryAside, type OpenEntry } from '../components/EntryAside';
import { STACK_ASIDE_WIDTH, StackAside } from '../components/StackAside';
import { HabitList, HabitStats, MonthStats } from '../components/HabitViews';
import { StackList, type SwipeDelete, type TaskDrag } from '../components/StackList';
import { TimeGrid, type MoveTarget } from '../components/TimeGrid';
import { wasOnboarded } from '../lib/onboarding';
import { reminderMenu, rowMenu } from '../lib/rowMenu';
import { SPEECH_DOCK_ROOM, SpeechDock } from '../components/SpeechDock';
import { FeedList } from '../components/FeedList';
import { changeSuggestStore, loadSuggestStore, type SuggestStore } from '../lib/suggestStore';
import { shownSuggestions } from '../lib/shownSuggestions';
import { setFormSuggestSource } from '../lib/formSuggest';
import { WidthProbe } from '../components/WidthProbe';
import { ARROW_SAVE, CLOSED_ARROW, ViewSwitch, ViewSwitchClosed, closedWordExtra, useViewSwitch, useWideExtra, type CalendarView } from '../components/ViewSwitch';
import { shareDayTimes } from '../modules/detox-share';

/** So nah am oberen oder unteren Rand rollt die Seite beim Ziehen mit */
const ROLL_EDGE = 72;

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

// Profilkreis auf kleinen Handys (unter 390 pt) ein Viertel kleiner, Druckfläche bleibt 44 (Maria, 2026-12-30, Pin im
// Simulatorbild: „Das kann auf kleinen Bildschirmen etwas kleiner sein“)
const SMALL_PHONE = 390;

function Day({ me }: { me: string }) {
  const { session } = useSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const hidden = useHiddenEvents();
  // Ausgeschaltete eigene Arten aus „Deine Kalender“ (Blatt F)
  const off = useHiddenCalendars();
  const [data, setData] = useState<Data | null>(null);
  // Fragt die Krabbe nach Mitteilungen, macht das Sprechen-Fenster in Ruhe Platz (nichts liegt übereinander)
  const [asking, setAsking] = useState(false);
  // Krabbe fragt nach dem Startpunkt der Wegzeit: Das Sprechen-Fenster macht ebenso Platz
  const [askingStart, setAskingStart] = useState(false);
  // Solange ein Vorschlag gegriffen ist, rollt die Seite nicht mit (`DragLock`)
  const [locked, setLocked] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // Breite des Titels im Kopf (Handy): So schmal wird der Titelblock nie, das Datum rückt vorher darunter
  const [titleWidth, setTitleWidth] = useState(0);
  // Platz für „1 Tag“ im eingeklappten Knopf (Maria, 2026-12-30): Breite des Kopfs, des Datums und der Knöpfe mit Zahl
  const [headWidth, setHeadWidth] = useState(0);
  const [dateWidth, setDateWidth] = useState(0);
  const [controlsShort, setControlsShort] = useState(0);
  const [buttonHeight, setButtonHeight] = useState(0);
  const [speechCover, setSpeechCover] = useState(0);
  const [switchFull, setSwitchFull] = useState(0);
  const [deskWidth, setDeskWidth] = useState(0);
  const deskNarrow = deskWidth > 0 && switchFull > 0 && deskWidth < switchFull + space[4] + size.touchTarget;
  /* Profilkreis heißt in beiden Apps „Dein Konto“ */
  const profileButton = <IconButton icon="profile-circle" accessibilityLabel={t('Dein Konto')} onPress={() => router.push('/konto')} />;
  const [view, setView] = useState<CalendarView>('1');
  // Erster Tag im Raster, in Tagen ab heute; zurück nur bis heute, weil die Daten ab heute geladen werden
  const [offset, setOffset] = useState(0);
  // Höhe der Kopfleiste am Desktop: Der Name links steht auf ihrer Mittellinie
  const [barHeight, setBarHeight] = useState(0);
  // Rechte Spalte im Raster der Mitte (Maria, 2026-12-30: „Layout ?“): „Schließen“ auf der ersten Zeile der Kopfleiste,
  // auch wenn die Ansichtswahl in eine zweite Zeile rückt; der Titel auf der Mittellinie des Titels links
  const [rowOneMid, setRowOneMid] = useState(0);
  // Switch und Profilkreis in der zweiten Zeile: Der Profilkreis rückt an den rechten Rand (Maria Arkadieff, 2026-12-30,
  // Pin zwischen Feed und Profilkreis: „dieser gap darf wachsen“, „hier ist ja platz“)
  const [controlsWrapped, setControlsWrapped] = useState(false);
  // Zweite Zeile auf der Linie des Plus links (beide von oben im Fenster gemessen): Verschiebung nach unten
  const [actionMid, setActionMid] = useState(0);
  // Oberkante der zweiten Zeile in der Kopfleiste ohne Verschiebung, und ihre Höhe
  const [controlsBox, setControlsBox] = useState<{ top: number; height: number } | null>(null);
  const [deskHeadHeight, setDeskHeadHeight] = useState(0);
  // Seitenleiste am Desktop eingefahren: Icon-Leiste mit Zeichen und „+“ (Maria, 2026-12-29), das Gerät merkt es sich
  const [railed, setRailed, railKnown] = useRailChoice('kalender.seitenleiste.eingefahren');
  // Aus einer Mitteilung (Tagesplan): /?tag=JJJJ-MM-TT öffnet diesen Tag, solange er in den geladenen 14 Tagen liegt
  const { tag, ansicht } = useLocalSearchParams<{ tag?: string; ansicht?: string }>();
  // /feed (und /?ansicht=feed) öffnet den Feed, wie /network/feed in KiezCoins
  useEffect(() => {
    if (ansicht === 'feed') setView('feed');
  }, [ansicht]);
  useEffect(() => {
    const diff = daysFromToday(tag);
    if (diff !== undefined) {
      setView('1');
      setOffset(diff);
    }
  }, [tag]);
  // Nach dem Speichern im Formular: der Tag des Eintrags (Koordinator, 2026-12-30). Die Ansicht bleibt; liegt er schon
  // im Bild (3 Tage, Woche), bleibt auch der erste Tag. Aus Stapel, Habits, Stats und Feed geht es nicht weg.
  useFocusEffect(
    useCallback(() => {
      const diff = daysFromToday(takeDayAfterSave());
      if (diff === undefined) return;
      const span = view === '1' ? 1 : view === '3' ? 3 : view === '7' ? 7 : 0;
      if (!span) return;
      setOffset((o) => (diff >= o && diff < o + span ? o : Math.min(diff, 14 - span)));
    }, [view]),
  );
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
  const switcher = useViewSwitch(locked);
  // Blatt F: Nur im Tag blendet die Switch aus, in 3 Tagen, Woche, Stapel, Habits und Stats steht sie ganz über dem Kopf
  const barOpen = switcher.open || view !== '1';
  // Der Kopf hat drei Stufen: alles in einer Zeile; das Datum unter dem Titel; die Knöpfe in eigener Zeile. Das Wort
  // darf nur den Platz nehmen, der in der Stufe, die mit Zahl gilt, übrig ist: Es lässt nichts weiter umbrechen.
  const headingNatural = titleWidth + (dateWidth ? space[8] + dateWidth : 0);
  const closedRoom =
    headWidth > 0 && titleWidth > 0 && controlsShort > 0
      ? headingNatural + space[4] + controlsShort <= headWidth
        ? headWidth - space[4] - headingNatural - controlsShort
        : titleWidth + space[4] + controlsShort <= headWidth
          ? headWidth - space[4] - titleWidth - controlsShort
          : headWidth - controlsShort
      : -1;
  const closedWord = useWideExtra(view);
  const closedExtra = closedWordExtra(closedWord.labels);
  // Reicht der Platz knapp nicht, rückt der Pfeil daneben enger an (`ARROW_SAVE`, gleiche Tippfläche). Am iPhone 17e
  // fehlten bei normaler Schrift gut 2 pt (Simulator am Mac, 2026-12-30).
  // Schon bei offener Switch gerechnet: Dann steht die eingeklappte vom ersten Bild an richtig, mit Wort oder Zahl
  const closedFits = closedExtra > 0 && closedRoom >= 0 && closedExtra <= closedRoom + ARROW_SAVE;
  const closedWide = !barOpen && closedFits;
  const closedTight = closedFits && closedExtra > closedRoom;
  // Breite der eingeklappten Switch mit Zahl, solange sie noch nicht im Kopf steht: Pille, Pfeil, Abstand und eine Lücke
  const closedShort = closedWord.labels ? soloSegmentWidth(closedWord.labels.short) + CLOSED_ARROW + space[4] : 0;
  const { desktop } = useDesktop();
  // Stift, ••• und Darüberfahren hängen an der Maus, nicht an der Breite (UX_UI_Regeln, Maria Arkadieff, 2026-12-30)
  const mouse = useMouse();
  const pointer = desktop || mouse;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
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
      // Gespeicherte Zeiten an Digital Detox geben; die Vorgabe 08:00–21:00 (ohne Zeile oder Netz) nicht
      if (times !== DAY_TIMES) shareDayTimes(times);
      setData({ list: all, events, saved, group: group ?? [], busy, stacks: stacks ?? [], habitDays, times, travel, suggest, suggestOn, doneTimes });
    });
  }, [me]);
  // Beim Öffnen und nach dem Anlegen neu laden
  useFocusEffect(load);
  // Fahrzeit gespeichert, auch live im offenen Formular daneben: nur die Fahrzeiten neu, „Losgehen“ steht gleich da
  useEffect(
    () =>
      onTravelSaved(() => {
        void loadTravelTimes().then((travel) => setData((d) => (d ? { ...d, travel } : d)));
      }),
    [],
  );
  // Neu schätzen nach geändertem Zuhause oder Ort, das vorher nicht ganz geklappt hat (etwa ohne Netz): jetzt nachholen
  useFocusEffect(
    useCallback(() => {
      void retryReestimate().then((changed) => {
        if (changed) void loadTravelTimes().then((travel) => setData((d) => (d ? { ...d, travel } : d)));
      });
    }, []),
  );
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
  // Was heute keinen Platz mehr hat, bekommt einen Vorschlag an einem der nächsten Tage (Maria, 2026-12-30)
  if (list && offset === 0 && shown && dayPlan?.on && data) laterSuggestions(list.rows, now, shown, data.times);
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

  // Ein Eintrag öffnet sich in der Zelle fürs Bearbeiten (Maria Arkadieff, 2026-12-30, grobes Layout „passt so“): eine
  // Zelle, die auf 0 steht und aufwächst, am Desktop als rechte Spalte, am Handy unter der Liste in derselben Spalte.
  // Was darüber stand, wird verschluckt und bleibt scrollbar. Die Seiten /neu, /termin, /eintrag und /habit bleiben
  // für Links von außen und fürs Anlegen.
  const [opened, setOpened] = useState<OpenEntry | null>(null);
  const edgeBack = useEdgeSwipeBack(opened && !desktop ? () => setOpened(null) : null);
  // Offener Eintrag rechts und zu wenig Platz für Kopfleiste und Seitenleiste: Die Seitenleiste tritt zurück, solange
  // der Eintrag offen ist (wie die rechte Spalte in KiezCoins erst ab einer Breite erscheint)
  const sideShown = !opened || windowWidth >= ASIDE_WIDTH + 2 * MAIN_PAD + BAR_WIDTH + ENTRY_ASIDE_WIDTH;
  // Eingefahren auf Wunsch oder, solange der Platz für die offene Leiste fehlt, von selbst (statt ganz zu verschwinden)
  const rail = railed || !sideShown;
  const open = (row: DayRow) => {
    // Termin aus Google (Blatt G): am Handy eigene Seite, am Desktop rechts
    if (row.source === 'event') {
      const event = data?.events.find((x) => x.id === row.id);
      if (!event) return;
      return setOpened({ id: row.id, group: false, event, travel: data?.travel.get(travelKey('calendar', row.id)) });
    }
    // Eintrag eines gemeinsamen Kalenders (Blatt E): erst ansehen und antworten, „Bearbeiten“ öffnet das Formular
    if (row.source === 'group') return setOpened({ id: row.id, group: true, view: true, day: days[0] });
    return setOpened({ id: row.id, group: false });
  };
  // „Bearbeiten“ im Menü: gleich das Formular, auch bei gemeinsamen Einträgen
  const edit = (row: DayRow) =>
    row.source === 'group' ? setOpened({ id: row.id, group: true }) : open(row);
  const openReminder = (r: Reminder) => setOpened({ id: r.id, group: false });
  // Habit geöffnet (Blatt H) aus Habits und Stats: erst ansehen, „Bearbeiten“ dort das Formular
  const openHabit = (r: Reminder) => setOpened({ id: r.id, group: false, habit: true });
  // Am Handy schließt die Zurück-Taste von Android die Zelle wie „Schließen“
  useEffect(() => {
    if (desktop || !opened || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpened(null);
      return true;
    });
    return () => sub.remove();
  }, [desktop, opened]);
  // Höhe der Liste am Handy: so hoch wächst die Zelle; währenddessen rollt die Liste mit, damit die Zelle oben ankommt
  const scrollRef = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void; scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  const [viewHeight, setViewHeight] = useState(0);
  // Wo die Liste stand, als die Zelle aufging: Beim Schließen rollt sie dorthin zurück
  const scrollY = useRef(0);
  const contentHeight = useRef(0);
  // Mitrollen beim Ziehen (Simulator 30.12.2026: lange Listen): Steht der Finger oben oder unten am Rand der Seite,
  // rollt sie weiter, auch wenn sie sonst während des Ziehens stillsteht (`DragLock`)
  const roll = {
    edge: (pageY: number): -1 | 0 | 1 => (pageY < insets.top + ROLL_EDGE ? -1 : pageY > windowHeight - insets.bottom - (desktop ? 0 : size.control + space[16]) - ROLL_EDGE ? 1 : 0),
    by: (dy: number) => {
      const max = Math.max(0, contentHeight.current - viewHeight);
      const next = Math.min(max, Math.max(0, scrollY.current + dy));
      const got = next - scrollY.current;
      if (!got) return 0;
      scrollY.current = next;
      scrollRef.current?.scrollTo({ y: next, animated: false });
      return got;
    },
  };
  // Knöpfe zum Abhaken offen: die Zeile ganz sichtbar, über „Neuer Termin“ (Simulator 2026-12-31, große Schrift)
  const reveal = (bottom: number) => {
    const limit = windowHeight - insets.bottom - (desktop ? 0 : size.control + space[16]) - space[8];
    if (bottom <= limit) return;
    const max = Math.max(0, contentHeight.current - viewHeight);
    const next = Math.min(max, scrollY.current + bottom - limit);
    if (next > scrollY.current) scrollRef.current?.scrollTo({ y: next, animated: !reduceMotion });
  };
  const scrollAtOpen = useRef<number | null>(null);
  const followCell = useCallback(() => {
    if (opened) scrollRef.current?.scrollToEnd({ animated: false });
    else if (scrollAtOpen.current !== null) scrollRef.current?.scrollTo({ y: Math.min(scrollY.current, scrollAtOpen.current), animated: false });
  }, [opened]);
  useEffect(() => {
    if (desktop) return;
    if (opened && scrollAtOpen.current === null) scrollAtOpen.current = scrollY.current;
    if (!opened) {
      const t = setTimeout(() => (scrollAtOpen.current = null), GROW_MS + 50);
      return () => clearTimeout(t);
    }
  }, [opened, desktop]);
  // Antippen = heute geschafft, noch einmal nimmt es zurück (wie der Haken in KiezCoins)
  const tick = (r: Reminder) =>
    (r.doneToday ? undoReminderDone(r.id) : markReminderDone(r.id))
      .then((ok) => {
        if (!ok) throw new Error();
        load();
      })
      .catch(() => Alert.alert(t('Hat nicht geklappt'), t(r.doneToday ? 'Der Haken ist noch da, das Zurücknehmen ist nicht gespeichert.' : 'Der Haken ist nicht gespeichert, der Eintrag ist noch offen.')));
  // Mehrere auswählen am Desktop (Maria Arkadieff, 2026-12-30: „amazing“ zum Mockup; Anlass: Aufgaben eines gelöschten
  // Stapels standen noch im Tag und ließen sich nur einzeln löschen). ⌘- oder Strg-Klick wählt, ⇧-Klick wählt alles
  // dazwischen, „Auswählen“ im Menü ist der sichtbare Weg; danach wählt ein einfacher Klick weiter. „Löschen“ und
  // „Auf morgen“ (Maria, 2026-12-30: „zweiter Knopf morgen Planen“) ohne Rückfrage wie im Stapel: an jeder Stelle bleibt
  // die Zeile mit „Rückgängig“ stehen, bis die Ansicht neu lädt. Eigene Aufgaben (auch Vorschläge) und Habits; Termine
  // nicht, die sagt man ab statt sie zu löschen (`appointmentMenu`). Habits lassen sich gemeinsam heute pausieren, aber
  // nicht über die Auswahl löschen, ihr Verlauf ginge mit (Maria Arkadieff, 2026-12-30, „Ja“ auf die Frage, ob Habits
  // wählbar sein sollen, etwa um mehrere heute zu pausieren).
  // Seit 2026-12-30 auch in den Ansichten Stapel und Habits: Regel „Die Funktionen sind überall gleich“ (Maria
  // Arkadieff, 2026-12-30). Dort ist jede Zeile eine Erinnerung. Nicht im Stapel rechts neben 3 Tagen und Woche: Die
  // Spalte ist so schmal, dass die Kästchen-Spalte Titel mitten im Wort umbrechen ließ („Telefonnum/mer“), und dort ist
  // Ziehen ins Raster die Aufgabe der Zeile.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [left, setLeft] = useState<Map<string, LeftHow>>(new Map());
  const anchor = useRef<string | null>(null);
  const pickWhere = !pointer ? null : span === 1 && !themed ? 'day' : view === 'stapel' ? 'stack' : view === 'habits' ? 'habits' : null;
  const canPick = (item: PickItem) => {
    const r = !item.source || item.source === 'reminder' ? data?.list.find((x) => x.id === item.id) : undefined;
    // Was im Tag mit dem gefüllten Punkt als Termin erscheint, ist nicht wählbar: auch „von … bis“ mit Datum ohne Stapel
    // (`dayRows`: Zeichen „termin“), sonst trug „Blutabnahme 9:30 bis 10:15“ ein Kästchen, „Zahnarzt 12:30“ nicht
    // (Prüfung des Koordinators am Mockup, 2026-12-30)
    return !!r && kindOf(r) !== 'termin' && !(r.onDate && r.atTime && r.untilTime && !r.stackId) && !(item.source && 'sign' in item && item.sign === 'termin');
  };
  // Mit Auswahl oder „Rückgängig“ steht die Leiste rechts im Kopf; das Datum macht ihr Platz
  const barShown = () => !!selection && (picked.size > 0 || leftRows.length > 0);
  // Titel und Datum im Kopf am Handy, wie sie dort stehen: gemessen von `WidthProbe`
  const headTitle = themed
    ? view === 'stapel' ? 'Stapel' : view === 'habits' ? 'Habits' : view === 'feed' ? 'Feed' : 'Stats'
    : span === 1 ? (offset === 0 ? 'Heute' : offset === 1 ? 'Morgen' : 'Tag') : rangeLabel(days);
  const headDate = () => (!themed && span === 1 && !barShown() ? dateLabel(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)) : '');
  const dayList = list?.rows ?? [];
  const asItem = (r: Reminder): PickItem => ({ key: r.id, id: r.id });
  const pool: PickItem[] =
    pickWhere === 'day'
      ? dayList
      : pickWhere === 'stack' && data
        ? stackShelf(data.list, data.stacks, now).flatMap((s) => s.cards).map(asItem)
        : pickWhere === 'habits' && data
          ? (({ today, week }) => [...today, ...week])(habitsToTick(data.list, now)).map(asItem)
          : [];
  const leftRows = pool.filter((r) => left.has(r.key));
  const pick = (row: PickItem, how: 'toggle' | 'range') => {
    const rows = pool.filter((r) => canPick(r) && !left.has(r.key));
    setPicked((old) => {
      const next = new Set(old);
      const from = anchor.current ? rows.findIndex((r) => r.key === anchor.current) : -1;
      const to = rows.findIndex((r) => r.key === row.key);
      if (how === 'range' && from >= 0 && to >= 0) rows.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((r) => next.add(r.key));
      else if (next.has(row.key)) next.delete(row.key);
      else next.add(row.key);
      return next;
    });
    anchor.current = row.key;
  };
  const unpick = () => {
    setPicked(new Set());
    anchor.current = null;
  };
  // Ein Termin über mehrere Zeilen ist eine Erinnerung: je Erinnerung einmal
  const idsOf = (rows: PickItem[]) => [...new Set(rows.map((r) => r.id))];
  const keysOf = (ids: string[]) => pool.filter((r) => ids.includes(r.id)).map((r) => r.key);
  const pickedRows = pool.filter((r) => picked.has(r.key));
  // Im Tag gilt „Auf morgen“ und „Pausentag“ nur für heute; Stapel und Habits zeigen immer heute
  const today = pickWhere !== 'day' || offset === 0;
  const reminderOf = (id: string) => data?.list.find((x) => x.id === id);
  // Auf morgen geht nur, was es auch einzeln im Menü kann (`canPostpone`); der Rest bleibt ausgewählt
  const movable = today ? idsOf(pickedRows).filter((id) => { const r = reminderOf(id); return !!r && canPostpone(r, now); }) : [];
  // Löschen nur Aufgaben; gewählte Habits bleiben gewählt
  const deletable = idsOf(pickedRows).filter((id) => { const r = reminderOf(id); return !!r && !isHabit(r); });
  // Pausentag: wie einzeln im Menü (`canSkip`), aus dem gemeinsamen Vorrat der Woche, also höchstens so viele,
  // wie er noch hat; der Rest bleibt gewählt
  const pauseLeft = pausesLeft(data?.list ?? []);
  const pausable = today ? idsOf(pickedRows).filter((id) => { const r = reminderOf(id); return !!r && isHabit(r) && canSkip(r, pauseLeft, now); }).slice(0, Math.max(0, pauseLeft)) : [];
  const leave = (ids: string[], how: LeftHow, run: (id: string) => Promise<boolean>) => {
    const keys = keysOf(ids);
    setLeft((m) => new Map([...m, ...keys.map((k) => [k, how] as const)]));
    setPicked((p) => new Set([...p].filter((k) => !keys.includes(k))));
    void Promise.all(ids.map((id) => run(id).then((ok) => (ok ? null : id)))).then((res) => {
      const failed = res.filter((id): id is string => !!id);
      if (!failed.length) return;
      const back = keysOf(failed);
      setLeft((m) => new Map([...m].filter(([k]) => !back.includes(k))));
      Alert.alert(t('Hat nicht geklappt'), t('Das ist nicht gespeichert, der Eintrag ist noch da.'));
    });
  };
  const deletePicked = () => {
    leave(deletable, 'deleted', (id) => archiveReminder(id, 'deleted'));
    anchor.current = null;
  };
  // Alter Tag für „Rückgängig“: `postponeReminder` setzt bei Aufgaben mit Datum den Tag auf morgen
  const before = useRef(new Map<string, string | null>());
  const movePicked = () => {
    movable.forEach((id) => before.current.set(id, reminderOf(id)?.onDate ?? null));
    leave(movable, 'moved', (id) => { const r = reminderOf(id); return r ? postponeReminder(r) : Promise.resolve(false); });
  };
  const [barRoom, setBarRoom] = useState(0);
  const [actsW, setActsW] = useState(0);
  const [countW, setCountW] = useState(0);
  const countFits = !barRoom || !actsW || barRoom - titleWidth - space[16] >= actsW + space[12] + countW;
  const pausePicked = () => leave(pausable, 'paused', (id) => skipReminderToday(id));
  const bringBack = (rows: PickItem[]) => {
    const ids = idsOf(rows);
    void Promise.all(
      ids.map((id) => {
        const how = left.get(rows.find((r) => r.id === id)!.key);
        const onDate = before.current.get(id);
        const run = how === 'deleted' ? restoreReminder(id) : how === 'paused' ? undoReminderSkip(id) : onDate ? setReminderDate(id, onDate) : undoPostpone(id);
        return run.then((ok) => (ok ? id : null));
      }),
    ).then((res) => {
      const back = keysOf(res.filter((id): id is string => !!id));
      setLeft((m) => new Map([...m].filter(([k]) => !back.includes(k))));
      if (back.length < keysOf(ids).length) Alert.alert(t('Hat nicht geklappt'), t('Das ist nicht gespeichert.'));
    });
  };
  const leftCount = (how: LeftHow) => idsOf(leftRows.filter((r) => left.get(r.key) === how)).length;
  const selection: Selection | undefined = pickWhere ? { keys: picked, can: canPick, pick, left, restore: (row) => bringBack([row]) } : undefined;
  // Anderer Tag oder andere Ansicht: Auswahl und Gelöschtes gelten nur hier
  useEffect(() => {
    unpick();
    setLeft(new Map());
  }, [offset, view]);
  // Esc hebt die Auswahl auf, Rückschritt oder Entf löscht, nur wenn gerade nicht in ein Feld geschrieben wird
  useEffect(() => {
    if (!selection || typeof window === 'undefined' || !picked.size) return;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === 'Escape') unpick();
      else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        deletePicked();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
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
    // Ein Vorschlag oder heute Eingeschobenes bleibt im Raster wie im Tag ein Einschieben, keine feste Uhrzeit
    if (to.day === day && (row.suggestion || data?.suggest.placed[row.key] || (data && placeOf(data).can(row)))) return insertAt(row, to.minute);
    // Habits gelten jeden Tag: Nie die Uhrzeit für alle Tage ändern, nur heute einschieben
    if (row.sign === 'habit' || row.sign === 'habitDone') return;
    const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const minutesOf = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
    const length = row.time && row.endTime ? minutesOf(row.endTime) - minutesOf(row.time) : null;
    const until = length && length > 0 ? hhmm(Math.min(24 * 60 - 1, to.minute + length)) : null;
    void moveReminder(row.id, to.day, hhmm(to.minute), until).then(saved('Der Eintrag ist nicht verschoben.'));
  };
  // Stapel neben 3 Tagen und Woche (Desktop): Aufgabe ins Raster ziehen plant sie ein. Eingeplant bleibt sie eine
  // Aufgabe auf ihrem Stapel, mit „von … bis“ (Zeichen ○) so lang wie ihre geschätzte Dauer, sonst eine Stunde.
  // Rechte Spalte am Desktop: Stapel neben 3 Tagen und Woche, darunter die Zelle; die Spalte wächst mit ihr in die Breite
  const [stackShown, setStackShown] = useState(true);
  const stackSide = desktop && span > 1 && !themed && stackShown && stackRoom && !!data;
  const asideWidth = opened ? ENTRY_ASIDE_WIDTH : stackSide ? STACK_ASIDE_WIDTH : 0;
  const [asideHeight, setAsideHeight] = useState(0);
  const asideRef = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  const followAside = useCallback(() => {
    if (opened) asideRef.current?.scrollToEnd({ animated: false });
  }, [opened]);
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
  // Vorschlag gegriffen und abgelegt (Maria Arkadieff, 2026-12-29: „einschieben geht über greifen und schieben“):
  // eingeschoben zu der Uhrzeit, an der die Zeile liegt, gemerkt auf dem Gerät wie „Um … einschieben“, also auch ohne
  // Netz. Die neue Reihenfolge steht sofort da; konnte das Gerät nicht speichern, kommt der alte Stand zurück.
  const insertAt = (row: DayRow, minute: number) => {
    const time = clockOf(minute);
    setData((d) => (d ? { ...d, suggest: { ...d.suggest, placed: { ...d.suggest.placed, [row.key]: time } } } : d));
    void changeSuggestStore((s) => ({ ...s, placed: { ...s.placed, [row.key]: time } })).then((next) => {
      if (next) return;
      load();
      Alert.alert(t('Hat nicht geklappt'), t('Das Gerät konnte es nicht speichern. Der Vorschlag steht noch da.'));
    });
  };
  const [yielded, setYielded] = useState<Yielded | null>(null);
  const placeOf = (d: Data): Place => ({
    // Nach Feierabend lässt sich alles Eigene ohne Uhrzeit greifen wie davor, auch Habits, was unter „Morgen zu tun“
    // wartet und Fristen von heute: Der Abend verlängert sich dann für heute
    can: (row) => row.source === 'reminder' && !row.done && !row.past && (!!row.suggestion || !!d.suggest.placed[row.key] || !!row.unplanned || ((!row.time || !!row.deadline) && now.getHours() * 60 + now.getMinutes() >= minutesOf(d.times.end))),
    // Heute selbst Eingeschobenes weicht wie ein Vorschlag (Maria, 2026-12-30: zwei Einträge auf 20:45)
    soft: (row) => !!row.suggestion || !!d.suggest.placed[row.key],
    // Aufgabe in den vollen Tag: Was an der Stelle weich liegt, weicht für heute unter „Ohne Uhrzeit“, alles zusammen.
    // „Rückgängig“ stellt den Stand davor wieder her: alte Uhrzeiten des Eingeschobenen, Vorschläge zurück.
    at: (row, minute, yieldKeys) => {
      if (!yieldKeys?.length) return insertAt(row, minute);
      const time = clockOf(minute);
      const keys = [row.key, ...yieldKeys];
      const before = { placed: Object.fromEntries(keys.flatMap((k) => (d.suggest.placed[k] ? [[k, d.suggest.placed[k]]] : []))), notToday: keys.filter((k) => d.suggest.notToday.includes(k)) };
      const undo = () => {
        setYielded(null);
        void changeSuggestStore((s) => ({
          ...s,
          placed: { ...Object.fromEntries(Object.entries(s.placed).filter(([k]) => !keys.includes(k))), ...before.placed },
          notToday: [...s.notToday.filter((k) => !keys.includes(k)), ...before.notToday],
        })).then(load);
      };
      setYielded({ keys: yieldKeys, by: row.title, undo });
      void changeSuggestStore((s) => ({
        ...s,
        placed: { ...Object.fromEntries(Object.entries(s.placed).filter(([k]) => !yieldKeys.includes(k))), [row.key]: time },
        notToday: [...new Set([...s.notToday.filter((k) => k !== row.key), ...yieldKeys])],
      })).then((next) => {
        if (next) return load();
        setYielded(null);
        load();
        Alert.alert(t('Hat nicht geklappt'), t('Das Gerät konnte es nicht speichern. Der Vorschlag steht noch da.'));
      });
    },
    roll,
    from: Math.max(now.getHours() * 60 + now.getMinutes(), minutesOf(d.times.start)),
    end: minutesOf(d.times.end),
  });
  const suggestionMenuOf = (row: DayRow): ActionItem[] => {
    const time = row.time ?? '';
    const mine = data?.list.find((x) => x.id === row.id);
    return resolveActions(
      SUGGESTION_MENU,
      {
        done: () => tickRow(row),
        insertAt: remember((s) => ({ ...s, placed: { ...s.placed, [row.key]: time } })),
        // Aufgabe ohne Tag: „Aufgabe einplanen“ wie am Stapel; Habits und anderes öffnen ihr Formular
        otherTime: () => {
          const r = data?.list.find((x) => x.id === row.id);
          return r && isUndated(r) && !desktop ? router.push(`/neu?id=${row.id}&einplanen=1`) : open(row);
        },
        notToday: remember((s) => ({ ...s, notToday: [...new Set([...s.notToday, row.key])] })),
        whyTime: () => router.push(`/warum?key=${encodeURIComponent(row.key)}`),
        // Wie „Löschen“ an jeder anderen Aufgabe im Tag; ein Habit löscht man nicht aus einem Vorschlag
        delete: mine && !isHabit(mine) ? () => confirmEnd(mine, 'deleted', saved('Das ist nicht gespeichert, der Eintrag ist noch da.')) : undefined,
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
    // Ein Habit hat im Tag dasselbe Menü wie in der Ansicht Habits (Pausentag, krank, Reise, Besuch); vorher bekam es
    // hier das Menü einer Aufgabe, und der Kasten zum Abhaken bot im Tag keinen Pausentag (2026-12-31)
    if (r && isHabit(r)) return habitMenuOf(r);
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
  const reminderMenuOf = (r: Reminder, onStack = false): ActionItem[] => {
    const end = (how: 'cancelled' | 'given_up' | 'deleted') => () => confirmEnd(r, how, saved('Das ist nicht gespeichert, der Eintrag ist noch da.'));
    return resolveActions(reminderMenu(r, now, { onStack }), {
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
  const stackItemMenu = (r: Reminder) => reminderMenuOf(r, true);
  // Im Stapel nach links gewischt: gelöscht wie „Löschen“ im Menü, nur ohne Rückfrage; „Rückgängig“ holt es zurück
  const swipeDelete: SwipeDelete = {
    remove: (r) => archiveReminder(r.id, 'deleted'),
    restore: (r) => restoreReminder(r.id),
    // Stapel löschen nimmt seine Aufgaben mit, auch eingeplante (Maria, 2026-12-30); „Rückgängig“ holt alles zurück
    removeStack: deleteStackWithTasks,
    restoreStack: restoreStackWithTasks,
    settle: load,
  };
  const newStack = async () => {
    const name = await askStackName('Neuer Stapel', 'Anlegen');
    if (!name) return;
    if (!(await createStack(name))) return Alert.alert(t('Hat nicht geklappt'), t('Der Stapel ist nicht angelegt.'));
    load();
  };
  // `onDelete` aus der Liste: löscht mit Animation und „Rückgängig“ statt Rückfrage (Maria, 2026-12-30)
  const stackMenuOf = (s: Stack, onDelete?: () => void): ActionItem[] =>
    resolveActions(STACK_MENU, {
      addTask: () => router.push(`/neu?stapel=${s.id}`),
      rename: async () => {
        const name = await askStackName('Stapel umbenennen', 'Speichern', s.name);
        if (name && name !== s.name) void renameStack(s.id, name).then(saved('Der neue Name ist nicht gespeichert.'));
      },
      delete: onDelete ?? (() =>
        Alert.alert(t('Stapel löschen?'), t('„{name}“ verschwindet. Die Aufgaben darauf bleiben als einzelne Karten.', { name: s.name }), [
          { text: t('Zurück'), style: 'cancel' },
          { text: t('Löschen'), style: 'destructive', onPress: () => void deleteStack(s.id).then(saved('Der Stapel ist noch da.')) },
        ])),
    });
  const join = (row: DayRow) =>
    answerGroupEntry(row.id, 'yes')
      .then(load)
      .catch((e) => Alert.alert(t('Hat nicht geklappt'), errorText(e)));

  // Knopf unten am Handy („Neuer Termin“): Seine Höhe wächst mit der Schrift, gemessen statt angenommen. Die Liste endet
  // mit dem üblichen Abstand über ihm. Dieser Abstand liegt unter Knopf und Sprechen und zählt deshalb wie Inhalt: Die
  // Liste rollt, sobald ihre letzte Zeile sonst unter dem Knopf läge (iPhone 17e, 2026-12-30).
  const buttonShown = !desktop && view !== 'stats' && !opened;
  const buttonRoom = Math.max(size.control, buttonHeight);
  // Offenes Sprechen-Fenster (Zuhören, langer Text) reicht höher als die Krabbe: Dann endet die Liste mit demselben
  // Abstand über ihm, auch wenn es fast den ganzen Bildschirm einnimmt.
  const speechEnd = speechCover > 0 ? speechCover + space[32] : 0;
  const listEnd = !desktop && opened ? 0 : Math.max(insets.bottom + (buttonShown ? buttonRoom + space[48] : space[32]) + SPEECH_DOCK_ROOM, speechEnd);
  const listCovered = buttonShown ? listEnd : !desktop && opened ? 0 : Math.max(insets.bottom + SPEECH_DOCK_ROOM, speechEnd);
  const newLabel = view === 'stapel' ? 'Neue Aufgabe' : view === 'habits' || view === 'stats' ? 'Neues Habit' : view === 'feed' ? 'Neuer Post' : 'Neuer Termin';
  // Im Feed legt der Knopf einen Post an (Blatt H, Seite „Neuer Post“), sonst einen Termin, eine Aufgabe oder ein Habit
  // Das Formular heißt wie der Knopf: „Neue Aufgabe“ aus Stapel, „Neues Habit“ aus Habits und Stats (2026-12-30)
  const rowOneHeight = rowOneMid ? 2 * rowOneMid : barHeight;
  // Die Kopfleiste beginnt wie die Seitenleiste bei `insets.top + ROW_ONE`; die Mitte des Plus meldet die Seitenleiste
  // von ihrer Oberkante aus. Die zweite Zeile rückt so weit nach unten, dass ihre Mitte auf derselben Linie liegt.
  const controlsShift =
    controlsWrapped && controlsBox && actionMid ? Math.max(0, Math.round(actionMid - insets.top - ROW_ONE - controlsBox.height / 2 - controlsBox.top)) : 0;
  const asideHeadHeight = barHeight && deskHeadHeight ? Math.round(ROW_ONE + barHeight + GRID + (deskHeadHeight - space[16]) / 2 - text.headline.lineHeight / 2 - CALENDAR_ROW_ONE - space[16]) : undefined;
  const entryAside = (phone: boolean) =>
    opened ? (
      <EntryAside
        fill
        contentStyle={phone ? { paddingLeft: 0, paddingRight: 0, paddingTop: insets.top + space[24], paddingBottom: insets.bottom + space[32] } : undefined}
        barHeight={phone ? undefined : rowOneHeight}
        headHeight={phone ? undefined : asideHeadHeight}
        myEmail={session?.user.email}
        entry={opened}
        groupEntry={opened.view ? data?.group.find((x) => x.id === opened.id) : undefined}
        me={me}
        onEdit={() => setOpened(opened.habit ? { id: opened.id, group: false } : { id: opened.id, group: true })}
        onChanged={load}
        onClose={() => setOpened(null)}
        onSaved={() => {
          setOpened(null);
          load();
        }}
      />
    ) : null;
  const create = () => router.push(view === 'feed' ? '/post' : view === 'stapel' ? '/neu?art=aufgabe' : view === 'habits' || view === 'stats' ? '/neu?art=habit' : '/neu');
  return (
    <CalendarFrame
      desktop={desktop}
      side={
        /* Desktop (Blatt F unten): links Name, Kopf-Aktion und Deine Kalender, rechts der Kalender */
        <DesktopSide
          railed={rail}
          ready={railKnown}
          onRail={setRailed}
          barHeight={rowOneHeight}
          onActionMid={setActionMid}
          top={insets.top + ROW_ONE}
          action={{ label: newLabel, onPress: create }}
          railLabels={{ open: 'Deine Kalender ausfahren', close: 'Deine Kalender einfahren' }}
          brand={
            <Text noTranslate style={styles.brand}>
              <Text noTranslate style={styles.brandStrong}>
                KiezCoins
              </Text>{' '}
              Calendar
            </Text>
          }
        >
          <CalendarSources me={me} compact onChange={load} />
        </DesktopSide>
      }
      aside={
        <AsideColumn width={asideWidth} onHeight={setAsideHeight}>
          <ScrollView ref={asideRef as never} scrollEnabled={!!opened} showsVerticalScrollIndicator={false} style={{ height: asideHeight }}>
            {stackSide ? (
              <View style={{ height: asideHeight }}>
                <StackAside onHide={() => setStackShown(false)} barHeight={barHeight}>
                  <StackList shelf={stackShelf(data.list, data.stacks, now)} now={now} onOpen={openReminder} onTick={tick} menuOf={stackItemMenu} stackMenuOf={stackMenuOf} onAdd={(s) => router.push(`/neu?stapel=${s.id}`)} desktop onDrag={dragTask} aside swipeDelete={swipeDelete} />
                </StackAside>
              </View>
            ) : null}
            <GrowCell axis="height" size={asideHeight} open={!!opened} onFrame={followAside} split={stackSide}>
              {entryAside(false)}
            </GrowCell>
          </ScrollView>
        </AsideColumn>
      }
      overlay={
        /* Außerhalb des Rasters folgt die gezogene Aufgabe dem Zeiger; darüber rastet sie in der Spalte ein */
        dragging && !dragging.at ? (
          <View pointerEvents="none" style={[styles.ghost, { left: dragging.x + 12, top: dragging.y + 8 }]}>
            <Text noTranslate numberOfLines={1} style={styles.ghostTitle}>
              {capitalize(dragging.title)}
            </Text>
          </View>
        ) : null
      }
    >
        <DragLock.Provider value={setLocked}>
        <TickReveal.Provider value={reveal}>
        <ScrollView
          ref={scrollRef as never}
          onLayout={(e) => setViewHeight(Math.round(e.nativeEvent.layout.height))}
          onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
          onContentSizeChange={(_w, h) => (contentHeight.current = h)}
          scrollEventThrottle={16}
          scrollEnabled={!locked}
          contentContainerStyle={[
            desktop ? styles.deskContent : [styles.content, span > 1 && styles.contentWide],
            { paddingTop: insets.top + (desktop ? ROW_ONE : space[24]), paddingBottom: listEnd },
          ]}
          coveredEnd={listCovered}
        >
          {desktop ? (
            /* Desktop (Blatt F): oben links Blättern und „Heute“, rechts Switch und Dein Konto; darunter der Titel */
            <View
              style={styles.deskBar}
              onLayout={(e) => {
                setBarHeight(Math.round(e.nativeEvent.layout.height) - GRID);
                setDeskWidth(Math.round(e.nativeEvent.layout.width));
              }}
            >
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
              {/* Ohne Höhe steht die Lücke mitten in der ersten Zeile: daran misst die rechte Spalte ihre erste Zeile */}
              <View style={styles.deskBarGap} onLayout={(e) => setRowOneMid(Math.round(e.nativeEvent.layout.y))} />
              {span > 1 && !themed && !stackShown && !opened && stackRoom ? (
                <Text style={styles.today} accessibilityRole="button" onPress={() => setStackShown(true)}>
                  Stapel daneben
                </Text>
              ) : null}
              {/* Switch und Profilkreis rücken zusammen in eine zweite Zeile, wenn die Switch in voller Breite nicht neben
                  Blättern und „Heute“ passt. Gekürzt ragte sie sonst unter den Profilkreis oder über den Rand (Bild von
                  Maria, Mac, 2026-12-30). Passen auch dort Switch und Profilkreis nicht nebeneinander, bleibt der
                  Profilkreis oben rechts und die Switch hat die zweite Zeile für sich. */}
              {deskNarrow ? profileButton : null}
              <View
                onLayout={(e) => {
                  const { y, height } = e.nativeEvent.layout;
                  setControlsWrapped(rowOneMid > 0 && y > rowOneMid);
                  const top = Math.round(y - controlsShift);
                  setControlsBox((b) => (b && b.top === top && b.height === Math.round(height) ? b : { top, height: Math.round(height) }));
                }}
                style={[
                  styles.deskControls,
                  deskNarrow ? styles.deskControlsAlone : switchFull ? { flexBasis: switchFull + space[4] + size.touchTarget } : null,
                  controlsWrapped && !deskNarrow ? styles.deskControlsWrapped : null,
                  // Zweite Zeile auf der Linie des Plus links: Mitte so weit unter der ersten Zeile wie das Plus unter der Kopfzeile
                  controlsWrapped && !deskNarrow ? { marginTop: controlsShift } : null,
                ]}
              >
                <View style={[styles.deskSwitch, controlsWrapped && !deskNarrow ? styles.deskSwitchWrapped : null]}>
                  <ViewSwitch view={view} onChange={choose} touch={switcher.touch} onFullWidth={setSwitchFull} />
                </View>
                {deskNarrow ? null : profileButton}
              </View>
            </View>
          ) : (
            // Eingeklappt bleibt die Switch unsichtbar stehen, ohne Höhe: Ihre Messungen gelten weiter, und beim Aufklappen
            // steht sie im ersten Bild fertig da. Neu aufgebaut war sie etwa 50 ms leer (Simulator am Mac, 2026-12-30).
            <View
              style={barOpen ? styles.switch : styles.switchAway}
              pointerEvents={barOpen ? 'auto' : 'none'}
              accessibilityElementsHidden={!barOpen}
              importantForAccessibility={barOpen ? 'auto' : 'no-hide-descendants'}
              aria-hidden={!barOpen}
            >
              <ViewSwitch view={view} onChange={choose} touch={switcher.touch} />
            </View>
          )}
          <View style={desktop ? [styles.deskInner, (span > 1 && !themed) || opened ? styles.deskInnerWide : null] : undefined}>
            <View
              style={[styles.head, !desktop && styles.headPhone]}
              onLayout={(e) => {
                setBarRoom(Math.floor(e.nativeEvent.layout.width));
                if (desktop) setDeskHeadHeight(Math.round(e.nativeEvent.layout.height));
                else setHeadWidth(Math.floor(e.nativeEvent.layout.width));
              }}
            >
              {/* Am Handy (Maria, 2026-12-30: „Layoutproblem“, der Pfeil lag auf dem Datum): Titel, Pfeile, Ansichtswahl und
                  Profilkreis überdecken sich nie. Fehlt Platz, rückt zuerst das Datum unter den Titel, erst dann die
                  Knöpfe in eine eigene Zeile rechts. Dafür hält der Titelblock mindestens die Breite des Titels. */}
              <View style={[styles.heading, !desktop && { minWidth: titleWidth, flexWrap: 'wrap' }]}>
                {themed ? (
                  <>
                    <Text style={styles.title} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                      {view === 'stapel' ? 'Stapel' : view === 'habits' ? 'Habits' : view === 'feed' ? 'Feed' : 'Stats'}
                    </Text>
                    {view === 'stats' ? (
                      <Text noTranslate style={styles.date}>
                        {monthLabel(now, month)}
                      </Text>
                    ) : null}
                  </>
                ) : span === 1 ? (
                  <>
                    <Text style={styles.title} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                      {offset === 0 ? 'Heute' : offset === 1 ? 'Morgen' : 'Tag'}
                    </Text>
                    {barShown() ? null : (
                      <Text noTranslate style={styles.date}>
                        {dateLabel(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))}
                      </Text>
                    )}
                  </>
                ) : (
                  <Text noTranslate style={styles.title} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                    {desktop ? rangeLong(days) : rangeLabel(days)}
                  </Text>
                )}
              </View>
              {/* Titel und Datum unsichtbar in ganzer Breite gemessen: Der sichtbare Titel kann umbrechen, wenn die
                  Systemschrift bei laufender App wächst, und meldet dann seine alte Breite */}
              {desktop ? null : (
                <>
                  <WidthProbe style={styles.title} maxScale={MAX_FONT_SCALE} noTranslate={!themed && span !== 1} onWidth={setTitleWidth}>
                    {headTitle}
                  </WidthProbe>
                  {headDate() ? (
                    <WidthProbe style={styles.date} noTranslate onWidth={setDateWidth}>
                      {headDate()}
                    </WidthProbe>
                  ) : null}
                </>
              )}
              {barShown() ? (
                <View style={styles.picked}>
                  {picked.size ? (
                    <>
                      {/* Die Zahl weicht, wenn neben dem Titel nicht genug Platz für sie und alle Knöpfe ist (drei Knöpfe,
                          wenn Aufgaben und Habits gewählt sind); die gelbe Fläche zeigt die Auswahl auch so */}
                      {countFits ? (
                        <Text style={styles.pickedCount} onLayout={(e) => setCountW(Math.ceil(e.nativeEvent.layout.width))}>
                          {t('{count} ausgewählt', { count: idsOf(pickedRows).length })}
                        </Text>
                      ) : null}
                      <View style={styles.pickedActs} onLayout={(e) => setActsW(Math.ceil(e.nativeEvent.layout.width))}>
                        {movable.length ? <Pill label="Auf morgen" small onPress={movePicked} /> : null}
                        {pausable.length ? <Pill label="Pausentag" small onPress={pausePicked} /> : null}
                        {deletable.length ? <Pill label="Löschen" small onPress={deletePicked} /> : null}
                        <IconButton icon="close" accessibilityLabel={t('Auswahl aufheben')} onPress={unpick} />
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={styles.pickedCount}>
                        {[leftCount('deleted') ? t('{count} gelöscht', { count: leftCount('deleted') }) : '', leftCount('moved') ? t('{count} auf morgen', { count: leftCount('moved') }) : '', leftCount('paused') ? t('{count} pausiert', { count: leftCount('paused') }) : ''].filter(Boolean).join(' · ')}
                      </Text>
                      <Pill label="Alle zurückholen" small onPress={() => bringBack(leftRows)} />
                    </>
                  )}
                </View>
              ) : null}
              {/* Mit Maus im schmalen Fenster steht die Auswahl-Leiste an der Stelle der Pfeile und des Profils (Maria
                  Arkadieff, 2026-12-30: Funktionen überall gleich, Maus oder Finger entscheidet, wie man sie erreicht). Sie
                  bleiben ohne Breite unsichtbar in der Zeile, damit der Kopf nicht niedriger wird und die Liste nicht springt. */}
              {desktop ? null : (
                <View style={[styles.headControls, barShown() && styles.controlsUnder]} pointerEvents={barShown() ? 'none' : 'auto'} onLayout={(e) => barShown() || setControlsShort(Math.ceil(e.nativeEvent.layout.width) + (barOpen ? closedShort : (closedWide ? -closedExtra : 0) + (closedTight ? ARROW_SAVE : 0)))}>
                  {view === 'stats' ? monthArrows : null}
                  {/* Am Handy blättern ‹ › in jeder Tagesansicht, auch im einzelnen Tag (Maria, 2026-12-30: „ich kann auch
                      nicht zum nächsten Tag gehen“). Kein Wischen dafür: waagerechtes Wischen ist für „Erledigt“ geplant. Der
                      linke Pfeil steht hier mitten in der Zeile, ohne den Einzug von `firstArrow` (der gilt am Desktop). */}
                  {themed ? null : (
                    <>
                      <IconButton icon="chevron-left" accessibilityLabel={t('Früher')} disabled={offset === 0} onPress={() => setOffset((o) => Math.max(0, o - span))} />
                      <IconButton icon="chevron-right" accessibilityLabel={t('Später')} disabled={offset + span >= 14} onPress={() => setOffset((o) => Math.min(14 - span, o + span))} />
                    </>
                  )}
                  {barOpen ? null : (
                    <ViewSwitchClosed
                      view={view}
                      onOpen={switcher.touch}
                      wide={closedWide}
                      tight={closedTight}
                      pillWidth={closedWord.labels ? soloSegmentWidth(closedWide ? closedWord.labels.wide : closedWord.labels.short) : undefined}
                    />
                  )}
                  {/* Misst auch bei offener Switch: Beim Zuklappen steht die Breite schon fest */}
                  {closedWord.probe}
                  {/* Profilkreis heißt in beiden Apps „Dein Konto“, oben rechts in jeder Ansicht */}
                  <IconButton icon="profile-circle" iconSize={windowWidth < SMALL_PHONE ? (appLook.isMono ? 16 : 26) : undefined} accessibilityLabel={t('Dein Konto')} onPress={() => router.push('/konto')} />
                </View>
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
                    <StackList shelf={stackShelf(data.list, data.stacks, now)} now={now} onOpen={openReminder} onTick={tick} menuOf={stackItemMenu} stackMenuOf={stackMenuOf} onAdd={(s) => router.push(`/neu?stapel=${s.id}`)} desktop={pointer} swipeDelete={swipeDelete} pick={pickWhere === 'stack' ? selection : undefined} />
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
                  <HabitList list={data.list} now={now} onTick={tick} onOpen={openHabit} menuOf={habitMenuOf} desktop={pointer} pick={pickWhere === 'habits' ? selection : undefined} />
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
                {list ? <DayList rows={list.rows} nowAt={list.nowAt} section={list.section} now={clock} onOpen={open} onJoin={join} onTick={offset === 0 ? tickRow : undefined} menuOf={menuOf} desktop={pointer} travel={data?.travel} openedId={desktop ? opened?.id : undefined} place={offset === 0 && data ? placeOf(data) : undefined} selection={pickWhere === 'day' ? selection : undefined} yielded={offset === 0 ? (yielded ?? undefined) : undefined} /> : null}
              </View>
            ) : grid ? (
              <TimeGrid grid={grid} today={day} compact={span === 7 && !desktop} wide={desktop} onOpen={open} onMove={move} todayOnly={data ? (row: DayRow) => (row.sign === 'habit' || row.sign === 'habitDone') && placeOf(data).can(row) : undefined} todayFrom={data ? Math.ceil(placeOf(data).from / 5) * 5 : undefined} menuOf={menuOf} travel={data?.travel} dropAtRef={dropAtRef} preview={dragging?.at ? { ...dragging.at, length: dragging.length, title: dragging.title } : null} />
            ) : null}
          </View>
          {desktop ? null : (
            <GrowCell axis="height" size={viewHeight} open={!!opened} onFrame={followCell}>
              {/* Am iPhone schließt Zurückwischen vom linken Rand die Zelle, wie früher die eigene Seite */}
              {entryAside(true)}
            </GrowCell>
          )}
        </ScrollView>
        {/* Am iPhone schließt Zurückwischen vom linken Rand die Zelle, wie früher die eigene Seite. Ein Streifen über
            dem Seitenrand außerhalb der Rollfläche, sonst hält sie die Geste fest; schmal wie der Rand, er verdeckt kein Feld. */}
        {edgeBack ? <View style={styles.edgeStrip} {...edgeBack} /> : null}
        {/* Statusleiste am Handy: Die Liste läuft beim Rollen darunter, nicht über die Uhrzeit des Telefons
            (Simulator am Mac, 2026-12-30); wie in KiezCoins endet der Inhalt an ihrer Unterkante */}
        {desktop ? null : <View pointerEvents="none" style={[styles.statusCover, groundStyle, { height: insets.top }]} />}
        </TickReveal.Provider>
        </DragLock.Provider>
        {/* Fragen nach Name und Stapel (Neuer Stapel, Umbenennen, Stapel wechseln), dieselben Dialoge wie in KiezCoins */}
        <StackDialogHost />
        {/* Krabbe fragt nach Mitteilungen (Blatt M), nur am Handy */}
        {desktop ? null : <AskPush userId={me} onOpenChange={setAsking} />}
        {/* Krabbe fragt einmal nach dem Startpunkt der Wegzeit, wenn ein Weg ohne eigene Orte gewählt wird */}
        <AskStart userId={me} onOpenChange={setAskingStart} />
        {/* Die Kopf-Aktion nennt, was angelegt wird (Blatt H); am Desktop steht sie in der linken Spalte */}
        {/* Stats hat im Entwurf keinen Knopf (Blatt H); der Grund unter dem Knopf deckt die Liste ab */}
        {desktop || view === 'stats' || opened ? null : (
          <View style={[styles.bottom, groundStyle, { paddingBottom: insets.bottom + space[16] }]}>
            <View style={styles.bottomInner} onLayout={(e) => setButtonHeight(Math.ceil(e.nativeEvent.layout.height))}>
              <Button label={newLabel} icon="plus" onPress={create} maxScale={MAX_FONT_SCALE} />
            </View>
          </View>
        )}
        {/* Sprechen (Maria Arkadieff, 2026-12-29): schwebend über dem Tag, am Handy über „Neuer Termin“, am Desktop unten in der Mitte */}
        <SpeechDock
          bottom={insets.bottom + (desktop || view === 'stats' ? space[24] : space[16] + buttonRoom + space[12])}
          hidden={asking || askingStart}
          onCover={setSpeechCover}
          entries={data?.list ?? []}
          events={data?.events ?? []}
          onChanged={load}
          onOpenEntry={(id) => (desktop ? setOpened({ id, group: false }) : router.push(`/neu?id=${id}`))}
        />
    </CalendarFrame>
  );
}

/** „Dezember“, in einem anderen Jahr „Dezember 2025“ */
/** JJJJ-MM-TT in Tagen ab heute, nur in den geladenen 14 Tagen, sonst `undefined` */
function daysFromToday(day: string | undefined): number | undefined {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const [y, m, d] = day.split('-').map(Number);
  const n = new Date();
  const diff = Math.round((new Date(y, m - 1, d).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 86_400_000);
  return diff >= 0 && diff < 14 ? diff : undefined;
}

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
 * Raster am Desktop: Vorlage „Kalender-Raster“ im Paket (`CalendarFrame`: Zeile 1 bei 28, Mitte links bündig bis 1100,
 * 24 Luft + 24 Seitenrand bis zu den Linien), links die Vorlage `DesktopSide` (336 offen, eingefahren 96).
 */
const ROW_ONE = CALENDAR_ROW_ONE;
const ASIDE_WIDTH = DESKTOP_SIDE_WIDTH;
const MAIN_PAD = CALENDAR_MAIN_PAD;
/** Kopfleiste ohne Kürzen: Pfeile, „Heute“, Switch und Profilkreis (gemessen 29.12.2026) */
const BAR_WIDTH = 648;
const STACK_FROM = ASIDE_WIDTH + 2 * MAIN_PAD + BAR_WIDTH + STACK_ASIDE_WIDTH;

const styles = themed(() =>
  StyleSheet.create({
    // Desktop: Kopfleiste so breit wie das Raster, darunter Liste schmal oder Raster breit, beide an der linken Kante
    deskContent: { paddingHorizontal: MAIN_PAD, width: '100%', maxWidth: CALENDAR_MAIN_MAX + 2 * MAIN_PAD },
    deskBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[4], paddingBottom: GRID },
    deskControls: { flexDirection: 'row', alignItems: 'center', gap: space[4], flexGrow: 1, flexShrink: 1, minWidth: 0, justifyContent: 'flex-end' },
    deskControlsAlone: { flexBasis: '100%' },
    // Streifen fürs Zurückwischen über dem linken Rand der Zelle, schmaler als der Seitenrand: Er verdeckt kein Feld
    edgeStrip: { position: 'absolute', left: 0, top: 0, bottom: 0, width: space[16], zIndex: 10 },
    deskControlsWrapped: { justifyContent: 'space-between' },
    deskSwitchWrapped: { flexGrow: 0, alignItems: 'flex-start' },
    deskSwitch: { flexGrow: 1, flexShrink: 1, alignItems: 'flex-end', maxWidth: DESKTOP_SWITCH_WIDTH },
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
    deskInnerWide: { maxWidth: CALENDAR_MAIN_MAX },
    brand: { ...text.body, color: color.text.primary },
    brandStrong: { fontFamily: font.semiBold },
    // Tag, Stapel, Habits und Stats so breit wie der Tag in der Routine von KiezCoins (DESKTOP_DAY_WIDTH, Maria
    // 2026-12-21), samt 16 Rand je Seite. Vorher 680: Am Desktop standen Name und Kästchen zu weit auseinander
    // (Maria, 2026-12-29: „unnötig breit“).
    content: { paddingHorizontal: space[16], width: '100%', maxWidth: LIST_WIDTH, alignSelf: 'center' },
    // Raster am Desktop breiter, die Liste bleibt lesbar schmal
    contentWide: { maxWidth: CALENDAR_MAIN_MAX },
    switch: { paddingBottom: space[16], maxWidth: LIST_WIDTH },
    switchAway: { maxWidth: LIST_WIDTH, height: 0, overflow: 'hidden', opacity: 0 },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingBottom: space[16] },
    pending: { marginTop: -space[12] },
    pendingDesk: { marginTop: -space[8] },
    // Liegt über dem Kopf, ohne ihn höher zu machen: Titel und Liste springen nicht, wenn die Auswahl beginnt
    // Schalter bleiben in der Zeile, ohne Breite und unsichtbar: Der Kopf behält ihre Höhe
    controlsUnder: { width: 0, marginLeft: 0, overflow: 'hidden', opacity: 0 },
    pickedActs: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
    // Steht in der Kopfzeile wie die Schalter (Flex), rechtsbündig
    picked: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: space[12] },
    pickedCount: { ...text.body, color: color.text.secondary },
    heading: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: space[8] },
    // Handy: Kopf und Titelblock brechen um statt sich zu überdecken (Titel bleibt, Datum rückt darunter)
    headPhone: { flexWrap: 'wrap', rowGap: space[4] },
    headControls: { flexDirection: 'row', alignItems: 'center', gap: space[4], marginLeft: 'auto' },
    title: { ...text.headline, color: color.text.primary, flexShrink: 0 },
    date: { ...text.body, color: color.text.secondary, flexShrink: 1 },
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
    statusCover: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: color.bg.screen },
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

/**
 * Rechte Spalte am Desktop: so breit wie ihr Inhalt (Stapel oder offener Eintrag), sonst 0. Die Breite gleitet wie die
 * Zelle darin (`GROW_MS`), mit „Bewegung reduzieren“ springt sie. Die Linie zur Mitte steht nur, solange die Spalte da ist.
 */
function AsideColumn({ width, onHeight, children }: { width: number; onHeight: (h: number) => void; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const w = useRef(new Animated.Value(width)).current;
  useEffect(() => {
    w.stopAnimation();
    if (reduce) w.setValue(width);
    else Animated.timing(w, { toValue: width, duration: GROW_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
  }, [width, reduce, w]);
  return (
    <Animated.View style={[asideStyles.column, { width: w }, width === 0 && asideStyles.gone]} onLayout={(e) => onHeight(Math.round(e.nativeEvent.layout.height))}>
      {children}
    </Animated.View>
  );
}

const asideStyles = themed(() =>
  StyleSheet.create({
    column: { overflow: 'hidden', borderLeftWidth: 1, borderLeftColor: color.line.hairline },
    gone: { borderLeftWidth: 0 },
  }),
);
