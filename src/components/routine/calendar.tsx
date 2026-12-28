import { useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { eventDate, eventTime, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { useKaterChat } from '../../data/katerKi';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { addDays, capitalize, dayState, END_OF_DAY, isOverdue, isoWeekday, loadRoutineDays, localDate, weekStart, type Reminder, type RoutineDays } from '@kiezcoins/daten/data/reminders';
import { CALENDAR_TOP, calendarLevelBy, getCalendarLevel, setCalendarLevel, setCalendarMonth, setComposeDay, setFocusCard, setRoutineDay, useCalendarLevel, useCalendarMonth, useExpandedCard, useKaterLine, useRoutineData, useRoutineDay, type CalendarLevel } from '../../data/routineView';
import { doneOn, isUndatedEntry, occursOn, type GroupEntry } from '@kiezcoins/daten/data/groupEntryDates';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { color, space } from '@kiezcoins/ui/theme/tokens';
import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { appLook } from '@kiezcoins/ui/theme/look';
import { Text } from '@kiezcoins/ui/components/T';
import { KaterCheckIn } from './checkIn';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { HandButton } from './cards';
import { ComposeSlide } from './composeAside';
import { LEGEND_DAY } from './constants';
import { Saved, useToday } from './shared';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { Drifting } from './stack';
import { styles } from './styles';
import { dragPan } from '@kiezcoins/ui/lib/dragPan';

/**
 * „Neu anfangen“ nur, wenn der Monat schlecht lief (Maria, 2026-12-22: „Nur zeigen, wenn weniger als 80% Erfolgsrate“).
 * Erfolgsrate: geschaffte Tage voll, teilweise geschaffte halb, geteilt durch alle Tage mit Aufgaben im Monat.
 */
const RESTART_BELOW = 0.8;
function successRate({ done, partial, missed }: { done: number; partial: number; missed: number }) {
  const all = done + partial + missed;
  return all ? (done + partial / 2) / all : 1;
}

/** Bilanz unter dem Monat: zu, bis man sie aufklappt; bleibt offen, solange die App läuft (Maria, 2026-12-22) */
let summaryOpen = false;

export function RoutineCalendar({
  list,
  events,
  saved,
  variant = 'inline',
  dayBar = true,
  head = true,
}: {
  list: Reminder[];
  events: CalendarEvent[];
  saved: Saved[];
  /**
   * inline: Woche und Monat in der Liste (eigene Routine-Seite); week: nur Woche; panel: nur Monat, als Blatt;
   * month: nur Monat, fest, ohne Umschalter im Kopf (rechte Spalte am Desktop). Was ein breites Fenster nebeneinander
   * zeigen kann, schaltet es nicht um (Daria, 2026-11-29, Designprinzipien).
   */
  variant?: 'inline' | 'week' | 'panel' | 'month';
  /**
   * Textzeile zum Tag darunter. In den Stufen ohne (Daria, 2026-11-28: „When I am opening it it should not jump“):
   * Die Woche bleibt so niedriger als die kurze Liste danach, die Fläche wächst nur.
   */
  dayBar?: boolean;
  /** Kopf mit Monat und Zählung. In der Woche der Stufen ohne (Daria, 2026-11-28: „but no header“) */
  head?: boolean;
}) {
  // Monat oder Woche, geteilt mit dem Feed: Dieselbe Bewegung wie beim Aufklappen zeigt den ganzen Monat (Daria, 2026-11-14)
  const open = useCalendarMonth();
  // Kurz nach dem Erscheinen zählt kein Tippen: Das Loslassen des Fingers, der das Blatt aufgezogen hat, landet sonst
  // auf dem Monat und klappt ihn gleich wieder zu (Daria, 2026-11-14)
  const shownAt = useRef(Date.now());
  const settled = () => Date.now() - shownAt.current > 400;
  const monthMode = variant === 'panel' || variant === 'month' || (variant === 'inline' && open);
  // Fester Monat: Der Kopf nennt ihn nur, er klappt nichts auf oder zu
  const fixed = variant === 'month';
  const setOpen = setCalendarMonth;
  // Gewählter Tag (Daria, 2026-11-12): darunter steht, was an dem Tag war. Geteilt mit dem Tagesstapel: Ein Tipp auf
  // den Tag öffnet seinen Stapel (Daria, 2026-11-28)
  const picked = useRoutineDay();
  const setPicked = setRoutineDay;
  // Zweiter Tipp auf den Tag, der schon zu sehen ist, öffnet „Neue Erinnerung“ für diesen Tag (Daria, 2026-11-28:
  // „Hatten wir nicht darüber gesprochen, dass ein Tipp auf den Tag das Erstellen eines neuen Termins öffnet?“).
  // Ohne gewählten Tag ist heute zu sehen.
  const router = useRouter();
  // Am Desktop bleibt „Neu anfangen“ in der Spalte, am Handy schwebt es über den Rand
  const desktop = useDesktop();
  const wide = variant === 'month' || desktop;
  const gutter = usePageGutter();
  const tapDay = (day: string) => {
    // Desktop, rechte Spalte: ein Tipp zeigt den Tag und schiebt „Neue Erinnerung“ in die Spalte (Daria, 2026-11-30)
    if (variant === 'month') {
      setPicked(day === localDate() ? null : day);
      // Vergangene Tage zeigen nur, was daraus wurde: Dort legt man nichts mehr an
      if (day >= localDate()) setComposeDay(day);
      return;
    }
    if ((picked ?? localDate()) === day) router.push({ pathname: '/routine/new', params: { tag: day } });
    else setPicked(day === localDate() ? null : day);
  };
  const [days, setDays] = useState<RoutineDays | null>(null);
  const [summary, setSummaryState] = useState(summaryOpen);
  const setSummary = (next: boolean) => {
    summaryOpen = next;
    setSummaryState(next);
  };
  // Blättern (Daria, 2026-11-14): nach links wischen zeigt den nächsten Monat bzw. die nächste Woche, nach rechts den
  // vorigen. Wechsel zwischen Woche und Monat springt zurück zu heute.
  const [shift, setShift] = useState(0);
  // Zeilen des Monats fallen beim Aufklappen eine nach der anderen heraus und klappen beim Zuklappen von unten
  // wieder ein (Daria, 2026-11-14). `rows`: was gerade steht; „closing“ hält den Monat, bis er eingeklappt ist.
  const [rows, setRows] = useState<'week' | 'month' | 'closing'>(monthMode ? 'month' : 'week');
  const [entering, setEntering] = useState(variant === 'panel');
  const weekBefore = useRef<string | null>(null);
  // Blatt: Die Tage fallen beim Öffnen einmal heraus
  useEffect(() => {
    if (variant !== 'panel') return;
    const id = setTimeout(() => setEntering(false), MONTH_IN_MS);
    return () => clearTimeout(id);
  }, [variant]);
  useEffect(() => {
    setShift(0);
    if (variant !== 'inline') return;
    if (open) {
      setRows('month');
      setEntering(true);
      const id = setTimeout(() => setEntering(false), MONTH_IN_MS);
      return () => clearTimeout(id);
    }
    setRows((r) => (r === 'month' ? 'closing' : r));
    const id = setTimeout(() => setRows('week'), MONTH_OUT_MS);
    return () => clearTimeout(id);
  }, [open, variant]);
  const slide = useRef(new Animated.Value(0)).current;
  const go = useCallback(
    (dir: 1 | -1) => {
      setShift((n) => n + dir);
      slide.setValue(dir);
      Animated.timing(slide, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
    },
    [slide],
  );
  const goRef = useRef(go);
  goRef.current = go;
  const pan = useRef(
    dragPan({
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_e, g) => {
        if (g.dx < -40) goRef.current(1);
        else if (g.dx > 40) goRef.current(-1);
      },
    }),
  ).current;
  const slideStyle = useMemo(
    () => ({
      opacity: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.3, 1, 0.3] }),
      transform: [{ translateX: slide.interpolate({ inputRange: [-1, 1], outputRange: [-40, 40] }) }],
    }),
    [slide],
  );
  const now = new Date();
  const week = addDays(monthMode ? 0 : shift * 7, weekStart(now));
  const monthStart = monthMode ? new Date(now.getFullYear(), now.getMonth() + shift, 1) : new Date(week.getFullYear(), week.getMonth(), 1);
  const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
  // Laden ab dem früheren von Monatsanfang und Wochenanfang, bis zum späteren Ende
  const from = week < monthStart ? week : monthStart;
  const weekEnd = addDays(6, week);
  const to = weekEnd > monthEnd ? weekEnd : monthEnd;
  const key = `${localDate(from)} ${list.map((r) => `${r.id}:${r.doneThisWeek}:${r.skippedThisWeek ?? 0}`).join(',')}`;
  useEffect(() => {
    loadRoutineDays(from, to).then(setDays, () => setDays(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const today = localDate(now);
  const shownMonth = localDate(monthStart).slice(0, 7);
  const inMonth = (d: string) => d.slice(0, 7) === shownMonth;
  const counts = countDays(days, inMonth);
  // Aufgegeben und abgebrochen zählen wie geschafft (Daria, 2026-11-13)
  const countIn = (by?: Map<string, string[]>) => (by ? [...by].filter(([d]) => inMonth(d)).reduce((n, [, names]) => n + names.length, 0) : 0);
  const givenUpCount = countIn(days?.givenUpBy);
  const cancelledCount = countIn(days?.cancelledBy);
  const calledOffCount = countIn(days?.calledOffBy);
  const month = new Intl.DateTimeFormat(localeTag(), monthStart.getFullYear() === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }).format(monthStart);
  // Ohne gewählten Tag: heute, wenn es im gezeigten Zeitraum liegt, sonst der erste Tag
  const first = monthMode ? monthStart : week;
  const last = monthMode ? monthEnd : addDays(6, week);
  const shownDay = picked ?? (today >= localDate(first) && today <= localDate(last) ? today : localDate(first));

  const monthCells: (Date | null)[] = [
    ...Array.from({ length: isoWeekday(monthStart) - 1 }, () => null),
    ...Array.from({ length: monthEnd.getDate() }, (_, i) => addDays(i, monthStart)),
  ];
  while (monthCells.length % 7) monthCells.push(null);
  const weekRows: (Date | null)[][] =
    rows === 'week' ? [Array.from({ length: 7 }, (_, i) => addDays(i, week))] : Array.from({ length: monthCells.length / 7 }, (_, i) => monthCells.slice(i * 7, i * 7 + 7));
  if (rows === 'week') weekBefore.current = localDate(week);
  // Die Woche, die schon zu sehen war, bleibt stehen; die anderen Zeilen fallen heraus bzw. klappen ein
  const rowKey = (r: (Date | null)[]) => localDate(weekStart(r.find(Boolean) as Date));

  // Papierkorb-Zeile: ohne Kopf wie bisher unter dem Tag, mit Kopf Teil der Bilanz
  const ended =
    (head ? summary : dayBar || monthMode) && (givenUpCount || cancelledCount || calledOffCount) ? (
      // Ein Tipp öffnet den Papierkorb (erst „Eimer“, Daria 2026-11-30: „Papierkorb“) mit den beendeten Karten (Daria, 2026-11-30: „Wo sind die aufgegebenen Karten, wie
      // wäre es mit nem kleinen Button mit nem Eimer“): Die Zahlen sind der Knopf, der Papierkorb davor zeigt, wohin er führt.
      <Pressable
        onPress={() => router.push('/routine/papierkorb')}
        accessibilityRole="button"
        accessibilityHint={t('Öffnet den Papierkorb, dort holst Du Karten zurück')}
        hitSlop={8}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.calEndedRow, hovered && styles.calEndedHover, pressed && styles.pressed]}
      >
        <BinGlyph ink={color.text.primary} />
        <Text style={styles.calEnded}>
          {[
            givenUpCount || cancelledCount ? t('{givenUp} aufgegeben · {cancelled} abgebrochen', { givenUp: givenUpCount, cancelled: cancelledCount }) : '',
            calledOffCount ? t('{n} abgesagt', { n: calledOffCount }) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Pressable>
    ) : null;

  return (
    <View style={styles.cal}>
      {head ? (
      <View style={styles.calHead} accessibilityRole="header">
        {fixed ? (
          <Text noTranslate style={styles.groupTitle}>
            {month}
          </Text>
        ) : (
          <Pressable
            onPress={() => settled() && setOpen(!open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={t(open ? 'Kalender einklappen' : 'Ganzen Monat zeigen')}
            hitSlop={8}
            style={styles.calHeadMonth}
          >
            {/* Pfeil wie bei „Auffächern“ statt Dreieck aus der Schrift (Maria, 2026-12-22: „brauchen dafür ein adäquates Icon“) */}
            <Text noTranslate style={styles.groupTitle}>
              {month}
            </Text>
            <Chevron open={open} size={20} ink={color.text.primary} />
          </Pressable>
        )}
        {/* Bilanz zum Aufklappen (Maria, 2026-12-22: „Das hier möchte ich aufklappen wenn ich das will, sonst ist das
            Surface überlastet“): Zählung, Papierkorb und „Neu anfangen“ stehen erst nach einem Tipp unter dem Monat.
            Zu sieht man nur das Wort, im Ton und in der Größe der Zählung, die vorher hier stand. */}
        <Pressable
          onPress={() => setSummary(!summary)}
          accessibilityRole="button"
          accessibilityState={{ expanded: summary }}
          accessibilityLabel={t(summary ? 'Bilanz einklappen' : 'Bilanz zeigen')}
          hitSlop={8}
          style={({ pressed }: { pressed: boolean }) => [styles.calSummaryToggle, pressed && styles.pressed]}
        >
          <Text style={styles.calSummaryLabel}>{t('Bilanz')}</Text>
          {/* Offen ein X zum Schließen statt des Pfeils nach oben (Maria, 2026-12-22, Pin auf dem Pfeil: „X“) */}
          {summary ? <Icon name="close" size={18} color={color.text.primary} /> : <Chevron open={false} size={18} ink={color.text.primary} />}
        </Pressable>
      </View>
      ) : null}
      {/* Bilanz aufgeklappt dort, wo man getippt hat (Maria, 2026-12-22: „Bilanz bitte nach dem aufklappen dort platzieren
          wo man geklickt hat“): rechtsbündig direkt unter „Bilanz“, über dem Monat. Zählung, Papierkorb und „Neu anfangen“
          gehen als ein Block auf und zu. */}
      {head && summary ? (
        <View style={styles.calSummary}>
          <DayCount {...counts} small style={styles.calSummaryLegend} />
          {ended}
          {/* Neu anfangen: ein schräger Knopf wie „Nach Typ sortieren“, der schwebt (Daria, 2026-11-30: „einer dieser
              runden schrägen, die rumschweben, auf Mobil weiter außerhalb des Bildschirms“): am Handy ragt sein rundes
              Ende über den rechten Rand. */}
          {monthMode && successRate(counts) < RESTART_BELOW ? (
            <Drifting angles={['4deg', '4deg']} reach={wide ? 1 : 2} phase={2} style={[styles.restart, { marginRight: wide ? -space[8] : -(gutter + space[12]) }]}>
            <HandButton label={t('Neu anfangen')} onPress={() => router.push('/routine/neustart')} tone={color.text.primary} glyph={(ink) => <RestartGlyph ink={ink} />} />
          </Drifting>
          ) : null}
        </View>
      ) : null}
      <Animated.View
        style={[styles.calGrid, slideStyle]}
        {...pan.panHandlers}
        accessible={false}
        accessibilityActions={[
          { name: 'increment', label: t(monthMode ? 'Nächster Monat' : 'Nächste Woche') },
          { name: 'decrement', label: t(monthMode ? 'Voriger Monat' : 'Vorige Woche') },
        ]}
        onAccessibilityAction={(e) => go(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        <View style={styles.calRow}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <Text key={`h${d}`} noTranslate style={styles.calWeekday}>
              {weekdayShort(d)}
            </Text>
          ))}
        </View>
        {weekRows.map((r, i) => {
          const key = rowKey(r);
          const kept = key === weekBefore.current;
          // Im Blatt fallen alle Tage, die Zeilen haben schon ihre Höhe (keine Bewegung des Layouts)
          const mode =
            variant === 'panel'
              ? entering
                ? 'enter'
                : 'static'
              : rows === 'closing'
                ? kept
                  ? 'static'
                  : 'leave'
                : rows === 'month' && entering && !kept
                  ? 'enter'
                  : 'static';
          return (
            <CalRow
              key={key}
              mode={mode}
              index={i}
              daysOnly={variant === 'panel'}
              delay={mode === 'enter' ? i * ROW_STAGGER : (weekRows.length - 1 - i) * ROW_STAGGER_OUT}
            >
              {r.map((d, j) =>
                d ? (
                  <CalDay
                    key={localDate(d)}
                    date={d}
                    kinds={color.routine.bubble ? kindsOf(localDate(d), today, list, events, saved) : undefined}
                    col={j}
                    today={today}
                    days={days}
                    picked={(picked ?? today) === localDate(d)}
                    onPress={() => settled() && tapDay(localDate(d))}
                  />
                ) : (
                  <View key={`e${j}`} style={styles.calCell} />
                ),
              )}
            </CalRow>
          );
        })}
      </Animated.View>
      {head ? null : ended}
      {dayBar ? <DayBar day={shownDay} today={today} days={days} list={list} events={events} saved={saved} /> : null}
    </View>
  );
}

const ROW_MS = 260;
// Etwas mehr Zeit für alles (Daria, 2026-11-14: „give everything a little time“)
const ROW_STAGGER = 85;
const ROW_STAGGER_OUT = 35;
/** Tage fallen einzeln heraus (Daria, 2026-11-14): je Spalte etwas später, dazu ein kleiner Zufall je Tag */
/** So lange federt ein Tag ungefähr, bis er ruhig liegt */
const DAY_MS = 900;
const DAY_STAGGER = 35;
const DAY_JITTER = 100;
/** So lange dauert das Herausfallen des ganzen Monats höchstens */
const MONTH_IN_MS = 6 * ROW_STAGGER + 6 * DAY_STAGGER + DAY_JITTER + DAY_MS;
const MONTH_OUT_MS = ROW_MS + 6 * ROW_STAGGER_OUT;

/** Was die Zeile ihren Tagen sagt: herausfallen, einklappen oder stehen, und ab wann */
const RowAnim = createContext<{ mode: 'static' | 'enter' | 'leave'; delay: number; index: number }>({ mode: 'static', delay: 0, index: 0 });
/** Fallhöhe: von oberhalb des Kalenders, je tiefer die Zeile, desto weiter (Daria, 2026-11-14: „von oben fallen“) */
const FALL_FROM = 70;
const FALL_PER_ROW = 52;

/** Fester kleiner Zufall je Tag, damit die Tage unregelmäßig fallen, aber bei jedem Mal gleich */
function jitterOf(d: string, range: number): number {
  let h = 3;
  for (const c of d) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % range;
}

export type BubbleKind = 'event' | 'task' | 'saved';

/** Arten der Einträge eines Tages, wie in der kurzen Liste gezählt; höchstens vier Blasen */
export function kindsOf(day: string, today: string, list: Reminder[], events: CalendarEvent[], saved: Saved[]): BubbleKind[] {
  const dayOf = (date?: string) => (!date || date < today ? today : date);
  const kinds: BubbleKind[] = [
    ...events.filter((e) => eventDate(e) === day).map(() => 'event' as const),
    ...list.filter((r) => r.onDate && dayOf(r.onDate) === day).map(() => 'task' as const),
    ...saved.filter((e) => dayOf(localDate(new Date(e.startsAt))) === day).map(() => 'saved' as const),
  ];
  return kinds.slice(0, 4);
}

/**
 * Freiraum der Zahl im Tageskreis, gemessen vom Mittelpunkt (2026-11-29, 17 px Space Grotesk): Ziffern halb so breit
 * wie 10 (zwei) bzw. 5 (eine) und halb so hoch wie 7, dazu 2,5 px Luft. Am Desktop (18 px) bleiben gut 2 px.
 */
const NUM_FREE = { two: 12.5, one: 7.5, high: 9.5 };
/** Wie weit (Anteil des Durchmessers) eine ruhende Blase in den Freiraum der Zahl reichen darf (2026-12-23) */
const TUCK = 0.12;

/** Schwirren der Blasen: so weit (pt) um ihre Lage, eine Runde in `SWIRL_MS` */
const SWIRL_REACH = 2;
const SWIRL_MS = 7000;
const SWIRL_STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
/**
 * Ab und zu taucht eine Blase unter die Zahl (Maria, 2026-12-23: „ab und zu unter die Schrift … runterschwirren“):
 * Jede Blase einmal je `DIVE_MS`, Hin- und Rückweg zusammen `DIVE_SPAN` der Runde (gut 3 s), so tief, dass ihr
 * Mittelpunkt bis auf `DIVE_DEPTH` an die Mitte kommt. Die Blasen eines Tages tauchen nacheinander, nie zugleich.
 */
const DIVE_MS = 32000;
const DIVE_SPAN = 0.1;
const DIVE_DEPTH = 0.85;
/** Weicher Weg hinab, kurz verweilen, wieder hinauf (Anteile der Tauchzeit und der Tiefe) */
const DIVE_PATH: [number, number][] = [[0, 0], [0.15, 0.2], [0.3, 0.75], [0.4, 1], [0.6, 1], [0.7, 0.75], [0.85, 0.2], [1, 0]];
/** Ein Takt je Bewegung für alle Blasen der Seite, damit nicht jede ihre eigene Animation braucht */
const swirlValue = new Animated.Value(0);
const diveValue = new Animated.Value(0);
let swirlUsers = 0;
let swirlLoop: Animated.CompositeAnimation | null = null;
const nativeDriver = Platform.OS !== 'web';
/** Gemeinsame Takte; `null` bei „Bewegung reduzieren“, dann stehen die Blasen still */
function useSwirl(): { swirl: Animated.Value; dive: Animated.Value } | null {
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) return;
    swirlUsers += 1;
    if (!swirlLoop) {
      swirlLoop = Animated.parallel([
        Animated.loop(Animated.timing(swirlValue, { toValue: 1, duration: SWIRL_MS, easing: Easing.linear, useNativeDriver: nativeDriver })),
        Animated.loop(Animated.timing(diveValue, { toValue: 1, duration: DIVE_MS, easing: Easing.linear, useNativeDriver: nativeDriver })),
      ]);
      swirlLoop.start();
    }
    return () => {
      swirlUsers -= 1;
      if (!swirlUsers && swirlLoop) {
        swirlLoop.stop();
        swirlLoop = null;
      }
    };
  }, [reduce]);
  return reduce ? null : { swirl: swirlValue, dive: diveValue };
}

/** Lage der Blasen in Grad je Anzahl, 0° rechts, -90° oben: eine oben, zwei oben und unten, sonst paarweise */
const SLOTS = [[-90], [-90, 90], [-120, -60, 90], [-120, -60, 60, 120]];

/** Abstand eines Punkts zum Rechteck um den Mittelpunkt mit halber Breite a und halber Höhe b */
const outside = (x: number, y: number, a: number, b: number) => Math.hypot(Math.max(Math.abs(x) - a, 0), Math.max(Math.abs(y) - b, 0));

/**
 * Klartext (2026-11-29, Darias frühere Lösung neu gezeichnet): Die Einträge des Tages schwirren als Blasen im
 * Tageskreis, je Art eine Farbe, ohne Linie. Sie liegen am Rand, ragen darüber und sind dort abgeschnitten. Lage und
 * Größe hängen fest am Tag, damit nichts springt. Die Zahl bleibt frei (Daria, 2026-11-29, „Tageskreise lesbar“):
 * Die Blasen sitzen über, unter oder neben der Zahl und rücken nach außen, bis sie die Ziffern nicht mehr berühren.
 */
export function Bubbles({ day, kinds, size, dive = true }: { day: string; kinds: BubbleKind[]; size: number; dive?: boolean }) {
  const tone = color.routine.bubble;
  const clock = useSwirl();
  if (!tone) return null;
  // Wann die erste Blase des Tages taucht; die übrigen folgen gleichmäßig verteilt über die Runde
  const diveStart = jitterOf(`${day}t`, 100) / 100;
  const flip = jitterOf(day, 2) ? 1 : -1;
  const halfWide = Number(day.slice(8)) >= 10 ? NUM_FREE.two : NUM_FREE.one;
  return (
    <>
      {kinds.map((k, i) => {
        // Über und unter der Zahl, wo der Kreis am meisten Platz hat; daneben und in den Ecken bliebe nur ein Splitter
        const slot = SLOTS[kinds.length - 1][i] * flip;
        const angle = ((slot + jitterOf(`${day}${i}`, 20) - 10) * Math.PI) / 180;
        // Größer (Maria, 2026-12-23: „Die Blasen dürfen gerne größer sein“), vorher 0,32 bis 0,41
        const d = size * (0.42 + jitterOf(`${day}d${i}`, 10) / 100);
        let r = size / 2 + d * (0.05 + jitterOf(`${day}r${i}`, 15) / 100) - d / 2;
        // Die Blasen dürfen die Ziffern um `TUCK` ihres Durchmessers berühren (nicht an geschafften Tagen mit heller Zahl), sonst bliebe von der größeren Blase nur
        // derselbe schmale Streifen zwischen Zahl und Rand
        while (outside(Math.cos(angle) * r, Math.sin(angle) * r, halfWide, NUM_FREE.high) < d * (0.5 - (dive ? TUCK : 0))) r += 0.5;
        const cx = size / 2 + Math.cos(angle) * r;
        const cy = size / 2 + Math.sin(angle) * r;
        // Leicht schwirren (Maria, 2026-12-22: „bewegliche kleine Blasen … hätte ich gern wieder“): ein kleiner Kreis um
        // die feste Lage, je Blase versetzt, alle an einem gemeinsamen Takt
        const p = jitterOf(`${day}p${i}`, 100) / 100;
        const way = (f: (a: number) => number) => SWIRL_STEPS.map((u) => f(2 * Math.PI * (u + p)) * SWIRL_REACH);
        if (!clock) return <Animated.View key={i} pointerEvents="none" style={[styles.calBubble, { width: d, height: d, left: cx - d / 2, top: cy - d / 2, backgroundColor: tone[k] }]} />;
        const swirlX = clock.swirl.interpolate({ inputRange: SWIRL_STEPS, outputRange: way(Math.cos) });
        const swirlY = clock.swirl.interpolate({ inputRange: SWIRL_STEPS, outputRange: way(Math.sin) });
        // Tauchen: zur Mitte hin und zurück, versetzt je Blase; ragte der Weg übers Rundenende, rückt er davor.
        // Geschaffte Tage tauchen nicht: Dort steht die Zahl hell auf dunkler Fläche und verschwände in der Blase.
        const s = (diveStart + i / kinds.length) % 1;
        const at = Math.max(Math.min(s, 1 - DIVE_SPAN - 0.001), 0.001);
        const inputRange = [0, ...DIVE_PATH.map(([u]) => at + u * DIVE_SPAN), 1];
        const along = (to: number, base: Animated.AnimatedInterpolation<number>) =>
          dive ? Animated.add(base, clock.dive.interpolate({ inputRange, outputRange: [0, ...DIVE_PATH.map(([, v]) => v * to * DIVE_DEPTH), 0] })) : base;
        const transform = [{ translateX: along(size / 2 - cx, swirlX) }, { translateY: along(size / 2 - cy, swirlY) }];
        return <Animated.View key={i} pointerEvents="none" style={[styles.calBubble, { width: d, height: d, left: cx - d / 2, top: cy - d / 2, backgroundColor: tone[k], transform }]} />;
      })}
    </>
  );
}

/** Eine Kalenderzeile, die herausfallen (enter) oder einklappen (leave) kann */
function CalRow({
  mode,
  delay,
  index = 0,
  daysOnly = false,
  children,
}: {
  mode: 'static' | 'enter' | 'leave';
  delay: number;
  /** Nummer der Zeile, für die Fallhöhe */
  index?: number;
  /** Nur die Tage bewegen sich, die Zeile hat sofort ihre Höhe */
  daysOnly?: boolean;
  children: ReactNode;
}) {
  const v = useRef(new Animated.Value(mode === 'enter' && !daysOnly ? 0 : 1)).current;
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (mode === 'static' || daysOnly) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: mode === 'enter' ? 1 : 0, duration: ROW_MS, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [mode, delay, daysOnly, v]);
  const style = useMemo(
    () =>
      mode === 'static' || daysOnly
        ? null
        : {
            height: v.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
          },
    [mode, daysOnly, v, height],
  );
  const ctx = useMemo(() => ({ mode, delay, index }), [mode, delay, index]);
  return (
    <Animated.View style={[mode === 'static' || daysOnly ? null : styles.calRowClip, style]}>
      <View style={styles.calRow} onLayout={(e) => setHeight((h) => (h === e.nativeEvent.layout.height ? h : e.nativeEvent.layout.height))}>
        <RowAnim.Provider value={ctx}>{children}</RowAnim.Provider>
      </View>
    </Animated.View>
  );
}

function CalDay({
  date,
  col = 0,
  today,
  days,
  picked,
  onPress,
  kinds,
}: {
  date: Date;
  /** Klartext: Arten der Einträge an dem Tag, je eine Blase */
  kinds?: BubbleKind[];
  col?: number;
  today: string;
  days: RoutineDays | null;
  picked: boolean;
  onPress: () => void;
}) {
  const [size, setSize] = useState(0);
  const d = localDate(date);
  // Herausfallen: von leicht oben und schräg, mit kleinem Nachfedern; Einklappen: nach oben weg (Daria, 2026-11-14)
  const row = useContext(RowAnim);
  const fall = useRef(new Animated.Value(row.mode === 'enter' ? 0 : 1)).current;
  useEffect(() => {
    if (row.mode === 'static') {
      fall.setValue(1);
      return;
    }
    const enter = row.mode === 'enter';
    // Herausfallen als Feder: landet und springt leicht nach (Daria, 2026-11-14: „slightly bouncy“)
    const anim = enter
      ? Animated.spring(fall, {
          toValue: 1,
          delay: row.delay + col * DAY_STAGGER + jitterOf(d, DAY_JITTER),
          friction: 5.5,
          tension: 80,
          useNativeDriver: Platform.OS !== 'web',
        })
      : Animated.timing(fall, {
          toValue: 0,
          duration: 180,
          delay: row.delay + jitterOf(d, 30),
          easing: Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        });
    anim.start();
    return () => anim.stop();
  }, [row.mode, row.delay, col, d, fall]);
  const tilt = (jitterOf(d, 13) - 6) * 1.5;
  const fallStyle = useMemo(
    () =>
      row.mode === 'static'
        ? null
        : {
            // Früh sichtbar, damit man sie von oben fallen sieht
            opacity: fall.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' as const }),
            transform: [
              { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-(FALL_FROM + row.index * FALL_PER_ROW), 0] }) },
              { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: [`${tilt}deg`, '0deg'], extrapolate: 'clamp' as const }) },
            ],
          },
    [row.mode, row.index, fall, tilt],
  );
  const st = stateOf(days, d);
  // Ganz gefüllt nur, wenn alles geschafft ist (Daria, 2026-11-30); teilweise zeigt ein Bogen den Anteil
  const done = st.state === 'all';
  const partial = st.state === 'partial';
  const missed = st.state === 'missed';
  const isToday = d === today;
  const label = `${date.getDate()}${done ? `, ${t('alles geschafft')}` : partial ? `, ${t('teilweise geschafft')}` : missed ? `, ${t('ausgefallen')}` : ''}${isToday ? `, ${t('heute')}` : ''}`;
  return (
    <Pressable style={styles.calCell} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: picked }} accessibilityLabel={label}>
      <Animated.View
        onLayout={(e) => setSize(e.nativeEvent.layout.width)}
        style={[
          styles.calDay,
          done && styles.calDayDone,
          missed && styles.calDayMissed,
          isToday && !done && styles.calDayToday,
          // Klartext: heute mit zweitem Ring im Abstand, so hebt es sich von Tagen mit Einträgen ab
          appLook.isKlartext && isToday && styles.calDayTodayDone,
          // Klartext: Tag mit Einträgen, noch nicht geschafft: Ring in Tinte, damit die Blasen einen Rand haben
          appLook.isKlartext && !done && !missed && !partial && !!kinds?.length && styles.calDayToday,
          !appLook.isKlartext && picked && styles.calDayPicked,
          // Klartext: Der gewählte Tag ist ein Kreis in Senf, kein Rechteck unter der Zahl (Daria, 2026-11-30: „Was macht
          // das Rechteck hier?“). Geschafft bleibt die Tinte, dann zeigt ein Ring in Senf die Wahl.
          appLook.isKlartext && picked && (done ? styles.calDayPickedDone : styles.calDayPickedOn),
          (appLook.isKlartext || !!kinds?.length) && styles.calDayClip,
          fallStyle,
        ]}
      >
        {kinds?.length && size ? <Bubbles day={d} kinds={kinds} size={size} dive={!done} /> : null}
        {missed && size ? <Hatch id={d} size={size} /> : null}
        {partial && size ? <DayArc size={size} share={st.share} /> : null}
        <Text noTranslate style={[styles.calNum, done && styles.calNumDone, (missed || (partial && appLook.isKlartext)) && styles.calNumMissed, appLook.isKlartext && picked && !done && styles.calNumPicked]}>
          {date.getDate()}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** Zustand eines Tages aus den geladenen Tagen, je Eintrag gezählt */
export function stateOf(days: RoutineDays | null, d: string) {
  if (!days) return dayState(0, 0);
  // Ohne Namen (Erinnerung gelöscht) zählt ein geschaffter Tag als ein Eintrag
  const done = days.doneBy.get(d)?.length ?? (days.done.has(d) ? 1 : 0);
  return dayState(done, days.missed.has(d) ? (days.missedBy.get(d)?.length ?? 1) : 0);
}

/** Tage des gezeigten Monats je Zustand, für die Legende */
export function countDays(days: RoutineDays | null, inMonth: (d: string) => boolean) {
  const all = days ? [...new Set([...days.done, ...days.missed])].filter(inMonth).map((d) => stateOf(days, d).state) : [];
  return { done: all.filter((s) => s === 'all').length, partial: all.filter((s) => s === 'partial').length, missed: all.filter((s) => s === 'missed').length };
}

/**
 * Farbe des Bogens: die Rolle Fortschritt (Designprinzipien, `color.progress`), in Klartext und Mono Tinte. Der helle
 * Senf der geschafften Tage in Mono trägt als schmaler Bogen auf dem grauen Kreis nicht. Beim Zeichnen gelesen, damit
 * sie einem Wechsel des Looks folgt.
 */
/** Strich des Bogens; der Ring darunter hat die Stärke des Rings ausgefallener Tage */
const ARC_LINE = 4;
const ARC_RING = 1.5;

/**
 * Teilweise geschafft (Daria, 2026-11-30): ein Bogen von oben im Uhrzeigersinn, so lang wie der geschaffte Anteil.
 * Ganz herum heißt alles geschafft, dann füllt sich der Kreis. Muster der Aktivitätsringe: Ein offener Ring lädt zum
 * Schließen ein und tadelt nicht.
 */
export function DayArc({ size, share, line = ARC_LINE }: { size: number; share: number; line?: number }) {
  const r = (size - line) / 2;
  const round = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size} style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]} pointerEvents="none">
      <Circle cx={size / 2} cy={size / 2} r={(size - ARC_RING) / 2} stroke={color.progress.fill} strokeWidth={ARC_RING} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color.progress.fill} strokeWidth={line} fill="none" strokeLinecap="round" strokeDasharray={`${round * share} ${round}`} />
    </Svg>
  );
}

/**
 * Zählung der Tage im gezeigten Monat. In Klartext zugleich die Legende unter dem Monat (Daria, 2026-11-29: „was bedeutet schwarz hier?“): vor
 * jeder Zahl der Kreis, so wie er im Monat steht. Gefüllt heißt alles geschafft, der Bogen teilweise, schraffiert
 * ausgefallen (Daria, 2026-11-30).
 */
export function DayCount({ done, partial = 0, missed, style, small = false }: { done: number; partial?: number; missed: number; style?: object; small?: boolean }) {
  // `small`: aufgeklappte Bilanz, kleiner als der Kopf, in Tinte und leichtem Schnitt (2026-12-22)
  if (!appLook.isKlartext) return <CountLine parts={[`${done} ${t('geschafft')}`, `${partial} ${t('teilweise')}`, `${missed} ${t('ausgefallen')}`]} textStyle={small ? styles.calSummaryText : undefined} />;
  return (
    <WrapOrStack style={[styles.legend, style]} line={LEGEND_ROW}>
      <View style={styles.legendItem}>
        <View style={[styles.legendDay, styles.calDayDone]} />
        <Text style={small ? styles.calSummaryText : styles.legendText}>{`${done} ${t('geschafft')}`}</Text>
      </View>
      <View style={styles.legendItem}>
        <View style={styles.legendDay}>
          <DayArc size={LEGEND_DAY} share={0.5} line={2} />
        </View>
        <Text style={small ? styles.calSummaryText : styles.legendText}>{`${partial} ${t('teilweise')}`}</Text>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.legendDay, styles.calDayMissed, styles.calDayClip]}>
          {/* Im kleinen Kreis enger, damit es als Schraffur lesbar bleibt (drei Linien statt einer) */}
          <Hatch id="legend" size={LEGEND_DAY} step={3} line={1} />
        </View>
        <Text style={small ? styles.calSummaryText : styles.legendText}>{`${missed} ${t('ausgefallen')}`}</Text>
      </View>
    </WrapOrStack>
  );
}

/** Pfeil zum Auf- und Zuklappen, derselbe wie bei „Auffächern“ im Stapel: zu nach unten, offen nach oben */
function Chevron({ open, size, ink }: { open: boolean; size: number; ink: string }) {
  return (
    <View style={open ? styles.chevronUp : styles.chevronDown}>
      <Icon name="chevron-right" size={size} color={ink} />
    </View>
  );
}

/**
 * Zählung neben dem Monat ohne Kreise (Daria, 2026-11-30: „Aufbau“, „teil-weise“ brach mitten im Wort um): jede Angabe
 * bleibt ganz. Passen alle drei in eine Zeile, stehen sie dort mit Punkt dazwischen, sonst gleichmäßig untereinander.
 */
function CountLine({ parts, textStyle }: { parts: string[]; textStyle?: object }) {
  return (
    <WrapOrStack style={styles.countLine} line={COUNT_LINE} render={(stacked) =>
      parts.map((p, i) => (
        <Text key={i} noTranslate style={textStyle ?? styles.groupCount} numberOfLines={1}>
          {!stacked && i > 0 ? `· ${p}` : p}
        </Text>
      ))
    } />
  );
}

/**
 * Angaben nebeneinander, solange sie in eine Zeile passen, sonst gleichmäßig untereinander (Daria, 2026-11-30: „Aufbau“):
 * nie zwei oben und eine allein darunter. `line`: Höhe einer Zeile, höher heißt umgebrochen.
 */
function WrapOrStack({ style, line, children, render }: { style: object | object[]; line: number; children?: ReactNode; render?: (stacked: boolean) => ReactNode }) {
  // Breite, bei der die Zeile zuletzt nicht passte: Erst wenn mehr Platz da ist, wird es wieder versucht
  const [stackedAt, setStackedAt] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const stacked = stackedAt !== null && width <= stackedAt;
  return (
    <View
      style={[style, stacked && styles.countStacked]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setWidth(w);
        if (!stacked && h > line * 1.5) setStackedAt(w);
      }}
    >
      {render ? render(stacked) : children}
    </View>
  );
}
const COUNT_LINE = (StyleSheet.flatten(styles.groupCount).lineHeight as number | undefined) ?? 24;
/** Höhe einer Zeile der Legende: Text oder Kreis, je nachdem, was höher ist */
const LEGEND_ROW = Math.max((StyleSheet.flatten(styles.legendText).lineHeight as number | undefined) ?? 20, LEGEND_DAY);

/** Kleiner Papierkorb vor der Zählung beendeter Karten, in der Strichstärke der Icons: offener Korb mit Rand und Rillen */
function BinGlyph({ ink, size = 16 }: { ink: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M2 3.5h12" stroke={ink} strokeWidth={1.4} strokeLinecap="round" />
      <Path d="M3.3 3.5l1 10.2a.9.9 0 0 0 .9.8h5.6a.9.9 0 0 0 .9-.8l1-10.2" stroke={ink} strokeWidth={1.4} strokeLinejoin="round" />
      <Path d="M6.4 6v6M9.6 6v6" stroke={ink} strokeWidth={1.2} strokeLinecap="round" />
    </Svg>
  );
}

/** Schraffur ausgefallener Tage, im Tageskreis und als Muster in der Legende */
export function Hatch({ id, size, step = 6, line = 2 }: { id: string; size: number; step?: number; line?: number }) {
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <Pattern id={`hatch${id}`} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <Line x1={0} y1={0} x2={0} y2={step} stroke={color.routine.hatch} strokeWidth={line} />
        </Pattern>
      </Defs>
      <Rect width={size} height={size} rx={size / 2} fill={`url(#hatch${id})`} />
    </Svg>
  );
}

/**
 * Schmale Textleiste unter dem Kalender (Daria, 2026-11-12): nur Text, z. B. „Heute · 13:00 Zahnarzt · Klavier
 * spielen“. Gibt einen Überblick über den gewählten Tag, ohne die Karten darunter zu doppeln. Ohne Auswahl: heute.
 */
function DayBar({
  day,
  today,
  days,
  list,
  events,
  saved,
  lines = 2,
  style,
}: {
  day: string;
  today: string;
  days: RoutineDays | null;
  list: Reminder[];
  events: CalendarEvent[];
  saved: Saved[];
  lines?: number;
  style?: object;
}) {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const label = day === today ? t('Heute') : new Intl.DateTimeFormat(localeTag(), { weekday: 'short', day: 'numeric', month: 'numeric' }).format(date);
  const done = days?.doneBy.get(day) ?? [];
  const missed = days?.missedBy.get(day) ?? [];
  // Beendete stehen nicht mehr in der Liste: aufgegeben und abgebrochen mit Wort dahinter
  const ended = [
    ...(days?.givenUpBy.get(day) ?? []).map((w) => `${capitalize(w)} (${t('aufgegeben')})`),
    ...(days?.cancelledBy.get(day) ?? []).map((w) => `${capitalize(w)} (${t('abgebrochen')})`),
    ...(days?.calledOffBy.get(day) ?? []).map((w) => `${capitalize(w)} (${t('abgesagt')})`),
    ...(days?.skippedBy.get(day) ?? []).map((w) => `${capitalize(w)} (${t('ausgesetzt')})`),
  ];
  // Mit Uhrzeit zuerst, nach Zeit sortiert
  const timed: [string, string][] = [
    ...list.filter((r) => r.onDate === day && (r.atTime || r.untilTime)).map((r): [string, string] => [r.atTime ?? r.untilTime ?? '', capitalize(r.want)]),
    ...list.filter((r) => !r.onDate && (r.atTime || r.untilTime) && r.weekdays?.includes(isoWeekday(date))).map((r): [string, string] => [r.atTime ?? r.untilTime ?? '', capitalize(r.want)]),
    ...events.filter((e) => eventDate(e) === day && !e.allDay).map((e): [string, string] => [eventTime(e.start), e.title]),
    ...saved.filter((e) => localDate(new Date(e.startsAt)) === day).map((e): [string, string] => [eventTime(e.startsAt), e.title]),
  ].sort((a, b) => a[0].localeCompare(b[0]));
  const timedNames = new Set(timed.map(([, n]) => n));
  // Ohne Uhrzeit: fällige Aufgaben ab heute, sonst was geschafft oder ausgefallen ist
  const untimed = [
    ...events.filter((e) => eventDate(e) === day && e.allDay).map((e) => e.title),
    ...(day >= today
      ? list
          .filter((r) => (r.onDate ? r.onDate === day : r.weekdays ? r.weekdays.includes(isoWeekday(date)) : day === today))
          // Ausgesetzte stehen hinten mit „(ausgesetzt)“
          .filter((r) => !days?.skippedBy.get(day)?.includes(r.want))
          .map((r) => capitalize(r.want) + (done.includes(r.want) ? ' ✓' : ''))
      : [...done.map((w) => `${capitalize(w)} ✓`), ...missed.map((w) => `${capitalize(w)} ✗`)]),
  ].filter((n) => !timedNames.has(n.replace(/ [✓✗]$/, '')));
  const items = [...timed.map(([time, name]) => `${time} ${name}`), ...untimed, ...ended];
  return (
    <Text noTranslate style={[styles.dayBar, style]} numberOfLines={lines} accessibilityLiveRegion="polite">
      {items.length ? [label, ...items].join(' · ') : `${label} · ${t('nichts geplant')}`}
    </Text>
  );
}


/** Stufe, ab der ein Zug an der Pille eine Stufe weiter geht */
const LEVEL_STEP = 56;
/** Linie unter der Pille, angefasst so dick */
const HANDLE_LINE_HELD = 2;
const LEVEL_NAMES = ['Kalender zu', 'Kater', 'Woche', 'Kurze Liste', 'Monat'];

/**
 * Kalender als Teil der Seite (Daria, 2026-11-28): „Statt Overlay ist der Kalender ein Teil des Screens in vier
 * States: komplett leer, Shortlist mit Events, nur Wochentage, komplett ausgeklappt. Zwischen der Karten-Ansicht und
 * der Ansicht Kalender ist eine schmale Pille, die anzeigt, dass man da schieben kann.“ Die Höhe folgt dem Inhalt mit
 * einer Feder, die Karten darunter rücken mit.
 */
export function RoutineCalendarStages({ list, events, saved }: { list: Reminder[]; events: CalendarEvent[]; saved: Saved[] }) {
  const level = useCalendarLevel();
  const katerLine = useKaterLine();
  // Ist eine Karte ausgeklappt, spricht der Kater dort (Daria, 2026-11-28)
  const cardOpen = !!useExpandedCard();
  // Schreibt die Person dem Kater oder wartet auf seine Antwort, bleibt er stehen (Maria Arkadieff, 2026-12-22)
  const chat = useKaterChat();
  const wake = useQuietAfter(level === 1 && !cardOpen && !chat.focused && !chat.waiting);
  return (
    <View>
      <GrowBox>
        {/* Reihenfolge (Daria, 2026-11-28): zu, Kater, Woche, kurze Liste, Monat. Der Kater bleibt über dem Kalender. */}
        {level >= 1 && !cardOpen ? (
          <View style={level >= 2 && styles.stageKater} onTouchStart={wake}>
            <KaterCheckIn line={katerLine} list={list} />
          </View>
        ) : null}
        {level === 3 ? (
          <ShortList list={list} events={events} saved={saved} />
        ) : level >= 2 ? (
          <RoutineCalendar list={list} events={events} saved={saved} variant="inline" dayBar={false} head={level === CALENDAR_TOP} />
        ) : null}
      </GrowBox>
      <CalendarHandle level={level} />
    </View>
  );
}

/** Nach so langer Ruhe klappt die Stufe „Kater“ zu */
export const KATER_QUIET_MS = 12_000;

/**
 * Der Kater geht nach einer Weile (Maria, 2026-12-21: „das alles sollte nach einer gewissen Zeit verschwinden“): Steht
 * nur er über dem Tag, klappt die Stufe nach `KATER_QUIET_MS` ohne Berührung zu, und die Karten rücken nach oben. Jede
 * Berührung des Katers (lesen, antworten) startet die Zeit neu, damit eine offene Frage nicht mitten im Antworten
 * verschwindet. Zurück kommt er über die Pille oder beim nächsten Start der App.
 */
function useQuietAfter(on: boolean): () => void {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useCallback(() => {
    clearTimeout(timer.current);
    if (!on) return;
    timer.current = setTimeout(() => {
      if (getCalendarLevel() === 1) setCalendarLevel(0);
    }, KATER_QUIET_MS);
  }, [on]);
  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);
  return start;
}

/**
 * Kalender in der rechten Spalte am Desktop (Daria, 2026-11-28, Entwurf B): Der Monat steht fest neben dem Tag, darüber
 * spricht der Kater, darunter stehen die nächsten drei Tage. Die Stufen und die Pille zum Schieben entfallen, und der
 * Kopf schaltet nicht mehr zwischen Woche und Monat (Daria, 2026-11-29: „dass die switch in dieser Ansicht unnötig
 * ist, ist gut“): Vorher folgte die Spalte der Stufe vom Handy und zeigte je nach Stand nur eine Woche.
 */
export function RoutineCalendarDesktop({ list, events, saved }: { list: Reminder[]; events: CalendarEvent[]; saved: Saved[] }) {
  const katerLine = useKaterLine();
  const cardOpen = !!useExpandedCard();
  // Tipp auf einen Tag: Kater und Kalender gleiten hinaus, „Neue Erinnerung“ kommt herein (Daria, 2026-11-30)
  return (
    <ComposeSlide
      kater={!cardOpen ? <KaterCheckIn line={katerLine} list={list} /> : null}
      calendar={
        <>
          <RoutineCalendar list={list} events={events} saved={saved} variant="month" dayBar={false} head />
          {/* In der schmalen rechten Spalte untereinander: nebeneinander wurden Namen und Termine abgeschnitten. Mehr Luft
              zum Monat (Maria, 2026-12-22, Pin zwischen Monat und „Heute“: „auch hier etwas Space“): 16 dazu, also 32. */}
          <View style={styles.shortAfterMonth}>
            <ShortList list={list} events={events} saved={saved} stacked />
          </View>
        </>
      }
    />
  );
}

/** Höhe folgt dem Inhalt mit einer Feder; der Inhalt misst sich frei, darunter rückt alles mit */
function GrowBox({ children }: { children: ReactNode }) {
  const height = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  const onLayout = (h: number) => {
    if (first.current) {
      first.current = false;
      height.setValue(h);
      return;
    }
    Animated.spring(height, { toValue: h, stiffness: 260, damping: 26, mass: 1, useNativeDriver: false }).start();
  };
  return (
    <Animated.View style={[styles.growBox, { height }]}>
      <View style={styles.growInner} onLayout={(e) => onLayout(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

/**
 * Heute, morgen, übermorgen als drei Kacheln nebeneinander; Tippen öffnet den Tag. Auch im Beispiel der Einführung
 * (TourDemo). Nebeneinander statt untereinander (Daria, 2026-12-01: „Liste über der gestrichelten Linie mit Terminen
 * für die nächsten Tage und Liste von heute … gerade optisch ähnlich. Liste unter der gestrichelten Linie bleibt wie sie
 * ist, die andere müssen wir anpassen“): Oben der Überblick über drei Tage, unter der Linie die Liste des Tages.
 */
export function ShortList({ list, events, saved, stacked = false }: { list: Reminder[]; events: CalendarEvent[]; saved: Saved[]; stacked?: boolean }) {
  const picked = useRoutineDay();
  const group = useRoutineData()?.group;
  const now = useToday();
  const today = localDate(now);
  const days = [0, 1, 2].map((i) => localDate(addDays(i, now)));
  return (
    <View style={styles.shortBox}>
      <View style={[styles.short, stacked && styles.shortStacked]}>
        {days.map((day) => {
          const on = (picked ?? today) === day;
          const items = shortItems(day, today, list, events, saved, group);
          // Mit Datum, auch bei Heute und Morgen (Daria, 2026-12-01: „Hier bitte auch das Datum von heute und morgen
          // anzeigen jedenfalls um Mitternacht“)
          // In der Kachel der Wochentag kurz („Fr.“), damit das Datum daneben passt
          const label = day === today ? t('Heute') : day === days[1] ? t('Morgen') : stacked ? longWeekday(day) : shortWeekday(day);
          const shown = items.slice(0, SHORT_ITEMS);
          const more = items.length - shown.length;
          const quiet = [styles.shortText, styles.shortEmpty, on && styles.shortTextOn];
          return (
            <Pressable
              key={day}
              onPress={() => setRoutineDay(day === today ? null : day)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.shortTile, stacked && styles.shortTileStacked, on ? styles.shortTileOn : styles.shortTileOff, pressed && styles.pressed]}
            >
              {/* Datum neben dem Namen des Tages (Daria, 2026-12-02: „datum neben heute“) */}
              <View style={styles.shortHead}>
                <Text noTranslate style={[styles.shortLabel, !stacked && styles.shortLabelTile, styles.shortHeadName, on && styles.shortTextOn]} numberOfLines={1}>
                  {label}
                </Text>
                <Text noTranslate style={[styles.shortDate, styles.shortHeadDate, on && styles.shortTextOn]} numberOfLines={1}>
                  {dayMonth(day)}
                </Text>
              </View>
              <View style={styles.shortItems}>
                {shown.length ? (
                  shown.map((item) => (
                    <Text
                      key={item.key}
                      noTranslate
                      style={[styles.shortText, on && styles.shortTextOn]}
                      // Rechte Spalte: ganze Titel, umgebrochen statt „…“ (Maria, 2026-12-21: „Bitte keine
                      // overflow-hidden“). In den Kacheln nebeneinander am Handy bleibt es bei einer Zeile.
                      numberOfLines={stacked ? undefined : 1}
                      // Tippen auf einen Termin springt zu seiner Karte und holt sie nach vorn (Daria, 2026-11-28)
                      onPress={() => {
                        setRoutineDay(day === today ? null : day);
                        setFocusCard(item.key);
                      }}
                    >
                      {item.text}
                    </Text>
                  ))
                ) : (
                  <Text noTranslate style={quiet} numberOfLines={2}>
                    {t('nichts geplant')}
                  </Text>
                )}
                {more > 0 ? (
                  <Text noTranslate style={quiet} numberOfLines={2}>
                    {/* Ausgeschrieben statt „+2“ (Daria, 2026-12-02: „2 andere Termine“) */}
                    {more === 1 ? t('1 anderer Termin') : t('{n} andere Termine', { n: more })}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {/* Leise Zeile unter der Liste (Daria, 2026-12-01: „Das sind alle deine Termine in den nächsten x Tagen.“) */}
      <Text style={styles.shortNote}>{t('Das sind alle Deine Termine in den nächsten {n} Tagen.', { n: days.length })}</Text>
    </View>
  );
}

/** Einträge je Kachel, der Rest als „2 andere Termine“ */
const SHORT_ITEMS = 2;

/** „Freitag“ */
const longWeekday = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(localeTag(), { weekday: 'long' }).format(new Date(y, m - 1, d));
};

/** „Fr.“ */
const shortWeekday = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(localeTag(), { weekday: 'short' }).format(new Date(y, m - 1, d));
};

/** „04.12.“ */
const dayMonth = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(localeTag(), { day: '2-digit', month: '2-digit' }).format(new Date(y, m - 1, d));
};

/**
 * Was an einem Tag im Stapel liegt, mit dem Schlüssel der Karte (wie in `RoutineList`): mit Uhrzeit zuerst, nach Zeit
 * sortiert. Wiederkehrendes und Überfälliges liegt heute.
 */
export function shortItems(day: string, today: string, list: Reminder[], events: CalendarEvent[], saved: Saved[], group: GroupEntry[] = []) {
  const dayOf = (date?: string) => (!date || date < today ? today : date);
  // Überfällige (Maria, 2026-12-22) stehen heute zuerst, ohne die Uhrzeit ihres alten Tages
  const overdue = list.filter((r) => day === today && !r.doneToday && isOverdue(r, new Date(`${today}T12:00:00`)));
  const items: { key: string; time: string; text: string }[] = [
    ...list.filter((r) => dayOf(r.onDate) === day && !overdue.includes(r)).map((r) => ({ key: `r:${r.id}`, time: r.atTime ?? r.untilTime ?? '', text: capitalize(r.want) })),
    ...events.filter((e) => eventDate(e) === day).map((e) => ({ key: `e:${e.id}`, time: e.allDay ? '' : eventTime(e.start), text: e.title })),
    ...saved.filter((e) => dayOf(localDate(new Date(e.startsAt))) === day).map((e) => ({ key: `s:${e.id}`, time: eventTime(e.startsAt), text: e.title })),
    // Gemeinsame Einträge mit dem Schlüssel ihrer Karte (groupCardKey); ohne Tag liegen sie heute wie eigene
    ...group
      .filter((e) => (isUndatedEntry(e) ? day === today && !doneOn(e, today) : occursOn(e, day)))
      .map((e) => ({ key: `g:${e.id}`, time: e.atTime ?? (e.untilTime && e.untilTime !== END_OF_DAY ? e.untilTime : ''), text: capitalize(e.want) })),
  ];
  const timed = items.filter((i) => i.time).sort((a, b) => a.time.localeCompare(b.time));
  return [
    ...overdue.map((r) => ({ key: `r:${r.id}`, time: '', text: `${t('Überfällig')}: ${capitalize(r.want)}` })),
    ...timed.map((i) => ({ ...i, text: `${i.time} ${i.text}` })),
    ...items.filter((i) => !i.time),
  ];
}

/**
 * Schmale Pille unter dem Kalender: nach unten ziehen macht ihn größer, nach oben kleiner, je eine Stufe pro Stück.
 * Tippen geht eine Stufe weiter, vom Monat zurück auf zu.
 */
function CalendarHandle({ level }: { level: CalendarLevel }) {
  const start = useRef<{ level: CalendarLevel; moved: boolean }>({ level, moved: false });
  const levelRef = useRef(level);
  levelRef.current = level;
  // Angefasst: Linie und Pille etwas dicker (Daria, 2026-11-28)
  const [held, setHeld] = useState(false);
  const pan = useMemo(
    () =>
      dragPan({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dy) > 6,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          start.current = { level: levelRef.current, moved: false };
          setHeld(true);
        },
        onPanResponderMove: (_e, g) => {
          if (Math.abs(g.dy) > 6) start.current.moved = true;
          setCalendarLevel(calendarLevelBy(start.current.level, Math.round(g.dy / LEVEL_STEP)));
        },
        onPanResponderRelease: () => {
          setHeld(false);
          if (!start.current.moved) setCalendarLevel(levelRef.current === CALENDAR_TOP ? 0 : levelRef.current + 1);
        },
        onPanResponderTerminate: () => setHeld(false),
      }),
    [],
  );
  return (
    <View
      style={styles.handle}
      {...pan.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('Kalender: {level}', { level: t(LEVEL_NAMES[level]) })}
      accessibilityHint={t('Ziehen oder tippen macht den Kalender größer oder kleiner')}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => setCalendarLevel(level + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
    >
      {/* Gestrichelt per SVG: Strichlänge frei wählbar, schwarz (Daria, 2026-11-28: „Linie schwarz und längere Striche“) */}
      <Svg width="100%" height={HANDLE_LINE_HELD} style={styles.handleLine}>
        <Line x1="0" y1={HANDLE_LINE_HELD / 2} x2="100%" y2={HANDLE_LINE_HELD / 2} stroke={color.text.primary} strokeWidth={held ? HANDLE_LINE_HELD : 1} strokeDasharray="12 6" />
      </Svg>
      <View style={styles.handleBarGap}>
        <View style={[styles.handleBar, held && styles.handleBarHeld]} />
      </View>
    </View>
  );
}

/**
 * Zeichen in „Neu anfangen“, gezeichnet wie das Zeichen in „Nach Typ sortieren“ (1,6 Strich, runde Enden): ein Kreis,
 * der oben offen ist und mit einem Pfeil von vorn beginnt.
 */
function RestartGlyph({ ink }: { ink: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M12.6 4.4A6 6 0 1 0 14 8.4M12.9 1.4v3.2H9.7" stroke={ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
