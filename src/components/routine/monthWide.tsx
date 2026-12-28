import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { addDays, capitalize, isoWeekday, loadRoutineDays, localDate, type Reminder, type RoutineDays } from '@kiezcoins/daten/data/reminders';
import { setRoutineDay, setRoutineDesktopView, useComposeDay, useRoutineData } from '../../data/routineView';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { HandFrame } from '@kiezcoins/ui/components/HandFrame';
import { appLook } from '@kiezcoins/ui/theme/look';
import { themed, color, font, space, stroke, text, shapes } from '@kiezcoins/ui/theme/tokens';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { Bubbles, countDays, DayArc, DayCount, Hatch, kindsOf, shortItems, stateOf } from './calendar';
import type { Saved } from './shared';
import { styles as routineStyles } from './styles';

/** Kreis des Tages in der breiten Ansicht, fest statt anteilig */
const DAY = 44;
/**
 * Innenabstand der Tageskarte, auf allen vier Seiten gleich (Daria, 2026-11-30: „Scheinbar fehlt der Karte links
 * Padding“). Die Fläche beim Zeigen reicht bis an die Kante der Zelle, Kreis, Ring um „heute“ und Text bleiben innen.
 * Wochentage und Legende stehen in derselben Flucht wie die Kreise.
 */
const PAD = space[12];

/**
 * Desktop: Monat über die ganze Breite (Daria, 2026-11-29: „Das ist die raumeffiziente Ansicht“). Sieben Spalten, je
 * Tag der Kreis wie im kleinen Kalender (geschafft in Tinte, Blasen je Art), darunter die Einträge als Text: Termine
 * mit Uhrzeit, geschaffte Gewohnheiten mit Haken. Termine bleiben auch rückblickend sichtbar (Daria, 2026-11-29). Ein
 * Klick auf einen Tag öffnet seinen Stapel, am Desktop zeigt der Hover das an.
 */
export function RoutineMonthWide({ list, events, saved }: { list: Reminder[]; events: CalendarEvent[]; saved: Saved[] }) {
  const [shift, setShift] = useState(0);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth() + shift, 1);
  const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
  const [days, setDays] = useState<RoutineDays | null>(null);
  const key = `${localDate(monthStart)} ${list.map((r) => `${r.id}:${r.doneThisWeek}`).join(',')}`;
  useEffect(() => {
    loadRoutineDays(monthStart, monthEnd).then(setDays, () => setDays(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const today = localDate(now);
  const cells = useMemo(() => {
    const out: (Date | null)[] = [
      ...Array.from({ length: isoWeekday(monthStart) - 1 }, () => null),
      ...Array.from({ length: monthEnd.getDate() }, (_, i) => addDays(i, monthStart)),
    ];
    while (out.length % 7) out.push(null);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const inMonth = (d: string) => d.slice(0, 7) === localDate(monthStart).slice(0, 7);
  const month = new Intl.DateTimeFormat(localeTag(), monthStart.getFullYear() === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }).format(monthStart);
  const open = (day: string) => {
    setRoutineDay(day === today ? null : day);
    setRoutineDesktopView('day');
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text noTranslate style={styles.month} accessibilityRole="header">
          {month}
        </Text>
        <Pressable onPress={() => setShift((s) => s - 1)} accessibilityRole="button" accessibilityLabel={t('Voriger Monat')} style={styles.arrow}>
          <Icon name="chevron-left" size={14} color={color.text.primary} />
        </Pressable>
        <Pressable onPress={() => setShift((s) => s + 1)} accessibilityRole="button" accessibilityLabel={t('Nächster Monat')} style={styles.arrow}>
          <Icon name="chevron-right" size={14} color={color.text.primary} />
        </Pressable>
        <View style={styles.flex} />
        <DayMonthSwitch value="month" />
      </View>
      <View style={styles.grid}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <Text key={`h${d}`} noTranslate style={styles.weekday}>
            {weekdayShort(d)}
          </Text>
        ))}
        {cells.map((d, i) => (d ? <WideDay key={localDate(d)} date={d} today={today} days={days} list={list} events={events} saved={saved} onOpen={open} /> : <View key={`e${i}`} style={styles.cell} />))}
      </View>
      {/* Legende wie im kleinen Monat (Daria, 2026-11-29: „was bedeutet schwarz hier?“), im Abstand der Spalte */}
      <DayCount {...countDays(days, inMonth)} style={styles.legend} />
    </View>
  );
}

function WideDay({
  date,
  today,
  days,
  list,
  events,
  saved,
  onOpen,
}: {
  date: Date;
  today: string;
  days: RoutineDays | null;
  list: Reminder[];
  events: CalendarEvent[];
  saved: Saved[];
  onOpen: (day: string) => void;
}) {
  const d = localDate(date);
  const st = stateOf(days, d);
  const done = st.state === 'all';
  const partial = st.state === 'partial';
  const missed = st.state === 'missed';
  const isToday = d === today;
  const kinds = kindsOf(d, today, list, events, saved);
  const items = shortItems(d, today, list, events, saved, useRoutineData()?.group);
  const habits = (days?.doneBy.get(d) ?? []).map((n) => `${capitalize(n)} ✓`);
  return (
    <Pressable
      onPress={() => onOpen(d)}
      accessibilityRole="button"
      accessibilityLabel={`${date.getDate()}, ${t('Tag öffnen')}`}
      style={styles.cell}
    >
      {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
        <>
          {/* Hover: der ganze Tag liegt auf der Fläche des Zeigens, ohne zusätzlichen Link (Daria, 2026-11-29:
              „Not neccessary, lass uns die Clickbarkeit anders darstellen“ zu „Tag öffnen ›“; „Hover - zwei
              unterschiedliche Farben. nicht nötig“) */}
          {hovered ? <HandFrame fill={color.nav.hoverFill ?? color.nav.selectedFill ?? color.text.primary} line={color.nav.hoverFill ?? color.nav.selectedFill ?? color.text.primary} seed={date.getDate()} /> : null}
          <View
            style={[
              routineStyles.calDay,
              styles.day,
              done && routineStyles.calDayDone,
              missed && routineStyles.calDayMissed,
              (isToday || (!done && !missed && !partial && kinds.length > 0)) && !done && routineStyles.calDayToday,
              isToday && routineStyles.calDayTodayDone,
              routineStyles.calDayClip,
            ]}
          >
            {kinds.length ? <Bubbles day={d} kinds={kinds} size={DAY} dive={!done} /> : null}
            {/* Schraffur wie im kleinen Monat und in der Legende darunter */}
            {missed ? <Hatch id={`wide${d}`} size={DAY} /> : null}
            {partial ? <DayArc size={DAY} share={st.share} /> : null}
            <Text noTranslate style={[routineStyles.calNum, done && routineStyles.calNumDone, (missed || (partial && appLook.isKlartext)) && routineStyles.calNumMissed]}>
              {date.getDate()}
            </Text>
          </View>
          {items.map((it) => (
            <Text key={it.key} noTranslate style={styles.line} numberOfLines={1}>
              {it.text}
            </Text>
          ))}
          {habits.map((h) => (
            <Text key={h} noTranslate style={[styles.line, styles.habit]} numberOfLines={1}>
              {h}
            </Text>
          ))}
        </>
      )}
    </Pressable>
  );
}

/** „Tag | Monat“ am Desktop: leichte Textreiter, der gewählte unterstrichen (Daria, 2026-11-29: „Sehr sweet“) */
export function DayMonthSwitch({ value }: { value: 'day' | 'month' }) {
  // Steht „Neue Erinnerung“ neben dem Tag, gibt die Mitte Breite ab; der Kopf des Formulars steht an dieser Stelle,
  // „Tag | Monat“ kommt mit dem Schließen zurück (Daria, 2026-11-30)
  if (useComposeDay() && value === 'day') return null;
  return (
    <View style={styles.switch} accessibilityRole="tablist">
      {(['day', 'month'] as const).map((v) => (
        <Pressable key={v} onPress={() => setRoutineDesktopView(v)} accessibilityRole="tab" accessibilityState={{ selected: value === v }}>
          <Text style={[styles.tab, value === v && styles.tabOn]}>{t(v === 'day' ? 'Tag' : 'Monat')}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: space[16] },
  legend: { marginTop: 0, paddingLeft: PAD },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  month: { ...text.pageTitle, color: color.text.primary },
  // Wie die Pfeile über dem Tag (routine/styles.ts, arrowWide)
  arrow: { width: 40, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: appLook.isKlartext ? stroke.primary : stroke.thin, borderColor: appLook.isKlartext ? color.text.primary : color.line.hairline, ...(shapes.outlined ? null : { borderWidth: 0, backgroundColor: shapes.fill }) },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 0 },
  weekday: { width: `${100 / 7}%`, ...text.meta, color: color.text.secondary, paddingLeft: PAD, paddingBottom: space[8] },
  cell: {
    width: `${100 / 7}%`,
    minHeight: 104,
    padding: PAD,
    gap: space[4],
    borderTopWidth: stroke.thin,
    borderTopColor: color.line.hairline,
    cursor: 'pointer',
  } as object,
  day: { width: DAY, height: DAY, marginBottom: space[2] },
  line: { ...text.small, color: color.text.primary },
  habit: { color: color.text.secondary },
  switch: { flexDirection: 'row', gap: space[20] },
  tab: { ...text.body, color: color.text.secondary, paddingBottom: space[4] },
  tabOn: { color: color.text.primary, fontFamily: font.medium, borderBottomWidth: 2, borderBottomColor: color.routine.ink },
}));
