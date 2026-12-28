import { Pressable, StyleSheet, View } from 'react-native';

import type { HabitCell, HabitDays } from '@kiezcoins/daten/data/habits';
import { habitCount, habitRow, habitsToTick } from '@kiezcoins/daten/data/habits';
import { capitalize, isoWeekday } from '@kiezcoins/daten/data/reminderDates';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { goalText } from '@kiezcoins/daten/data/reminderText';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { t } from '@kiezcoins/sprache/texts';
import { Text } from '@kiezcoins/ui/components/T';
import { color, palette, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';

/**
 * Habits zum Abhaken (Blatt H): „Heute“ und „Diese Woche noch“, das Quadrat antippen heißt geschafft, noch einmal
 * nimmt es zurück. Gedrückt halten (krank, Pausentag, öffentlich posten) kommt später.
 */
export function HabitList({ list, now, onOpen, onTick }: { list: Reminder[]; now: Date; onOpen: (r: Reminder) => void; onTick: (r: Reminder) => void }) {
  const { today, week } = habitsToTick(list, now);
  if (!today.length && !week.length) return <Text style={styles.empty}>Heute steht kein Habit an.</Text>;
  return (
    <View style={styles.all}>
      {today.length ? <Section title="Heute" items={today} onOpen={onOpen} onTick={onTick} /> : null}
      {week.length ? <Section title="Diese Woche noch" items={week} onOpen={onOpen} onTick={onTick} /> : null}
    </View>
  );
}

function Section({ title, items, onOpen, onTick }: { title: string; items: Reminder[]; onOpen: (r: Reminder) => void; onTick: (r: Reminder) => void }) {
  const open = items.filter((r) => !r.doneToday).length;
  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.name}>{title}</Text>
        <Text style={styles.count}>{t('{n} offen', { n: open })}</Text>
      </View>
      <View style={styles.rows}>
        {items.map((r, i) => (
          <View key={r.id} style={[styles.row, i > 0 && styles.rowLine]}>
            <Pressable
              onPress={() => onTick(r)}
              hitSlop={12}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: r.doneToday }}
              accessibilityLabel={t(r.doneToday ? 'Geschafft, tippen nimmt es zurück' : 'Heute geschafft')}
              style={styles.signCol}
            >
              <Sign sign={r.doneToday ? 'habitDone' : 'habit'} quiet={false} />
            </Pressable>
            <Pressable onPress={() => onOpen(r)} accessibilityRole="button" style={({ pressed }) => [styles.body, pressed && styles.pressed]}>
              <Text noTranslate style={[styles.title, r.doneToday && styles.quiet]}>
                {capitalize(r.want)}
              </Text>
              <Text noTranslate style={styles.sub}>
                {r.doneToday ? `${goalText(r)} · ${t('geschafft')}` : goalText(r)}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Stats, die letzten 7 Tage (Blatt H): eine Reihe je Habit, nur ansehen. Grün geschafft, Rot verpasst, Grau Pause. */
export function HabitStats({ habits, days, data, now, onOpen }: { habits: Reminder[]; days: string[]; data: HabitDays; now: Date; onOpen: (r: Reminder) => void }) {
  if (!habits.length) return <Text style={styles.empty}>Noch kein Habit. Leg eins an, dann siehst Du hier jede Woche.</Text>;
  return (
    <View>
      <View style={styles.head}>
        <Text style={[styles.name, styles.grow]}>Letzte 7 Tage</Text>
        <View style={styles.cells}>
          {days.map((day) => {
            const [y, m, d] = day.split('-').map(Number);
            return (
              <Text key={day} noTranslate style={styles.dayLetter}>
                {weekdayShort(isoWeekday(new Date(y, m - 1, d)))}
              </Text>
            );
          })}
        </View>
      </View>
      <View style={styles.rows}>
        {habits.map((r, i) => {
          const row = habitRow(r, days, data, now);
          const { done, of } = habitCount(r, row);
          return (
            <Pressable key={r.id} onPress={() => onOpen(r)} accessibilityRole="button" style={({ pressed }) => [styles.row, styles.statRow, i > 0 && styles.rowLine, pressed && styles.pressed]}>
              <View style={styles.statBody}>
                <Text noTranslate numberOfLines={1} style={styles.title}>
                  {capitalize(r.want)}
                </Text>
                <Text noTranslate numberOfLines={1} style={styles.sub}>
                  {`${goalText(r)} · ${t('{done} von {goal}', { done, goal: of })}`}
                </Text>
              </View>
              <View style={styles.cells} accessibilityLabel={t('{done} von {goal}', { done, goal: of })}>
                {row.map((cell, n) => (
                  <View key={days[n]} style={[styles.cell, cellStyle(cell)]} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const cellStyle = (cell: HabitCell) =>
  cell === 'done'
    ? { backgroundColor: palette.green }
    : cell === 'missed'
      ? { backgroundColor: palette.red }
      : cell === 'pause'
        ? { backgroundColor: color.line.section }
        : cell === 'open'
          ? { borderWidth: 1.5, borderColor: color.text.primary }
          : { backgroundColor: color.bg.surface };

const CELL = 20;

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[32] },
    head: { flexDirection: 'row', alignItems: 'baseline', gap: space[8], paddingBottom: space[12] },
    grow: { flex: 1 },
    name: { ...text.cardTitle, color: color.text.primary },
    count: { ...text.body, color: color.text.secondary },
    rows: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[12] },
    statRow: { alignItems: 'center', gap: space[12] },
    rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline },
    pressed: { opacity: 0.6 },
    signCol: { width: 18, height: text.bodyLarge.lineHeight, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    statBody: { flex: 1, minWidth: 0, gap: space[4] },
    title: { ...text.bodyLarge, color: color.text.primary },
    quiet: { color: color.text.secondary },
    sub: { ...text.small, color: color.text.secondary },
    cells: { flexDirection: 'row', gap: 4 },
    dayLetter: { ...text.caption, color: color.text.secondary, width: CELL, textAlign: 'center' },
    cell: { width: CELL, height: CELL, borderRadius: 3 },
    empty: { ...text.body, color: color.text.secondary, paddingVertical: space[16] },
  }),
);
