import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { HabitCell, HabitDays } from '@kiezcoins/daten/data/habits';
import { habitCount, habitRow, habitsToTick } from '@kiezcoins/daten/data/habits';
import { capitalize, isoWeekday } from '@kiezcoins/daten/data/reminderDates';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { goalText } from '@kiezcoins/daten/data/reminderText';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { t } from '@kiezcoins/sprache/texts';
import { ManageButton, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { color, palette, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';

type TickProps = { onTick: (r: Reminder) => void; menuOf: (r: Reminder) => ActionItem[]; desktop: boolean };

/**
 * Habits zum Abhaken (Blatt H): „Heute“ und „Diese Woche noch“. Die Zeile antippen heißt geschafft, noch einmal nimmt
 * es zurück. Gedrückt halten (am Desktop auch ••• beim Darüberfahren) öffnet das Menü: Heute geschafft, Ich bin heute
 * krank, Pausentag nehmen, Bearbeiten. Ein Habit mit Pause steht blass da und zählt nicht als verpasst.
 */
export function HabitList({ list, now, ...props }: { list: Reminder[]; now: Date } & TickProps) {
  const { today, week } = habitsToTick(list, now);
  if (!today.length && !week.length) return <Text style={styles.empty}>Heute steht kein Habit an.</Text>;
  return (
    <View style={styles.all}>
      {today.length ? <Section title="Heute" items={today} {...props} /> : null}
      {week.length ? <Section title="Diese Woche noch" items={week} {...props} /> : null}
    </View>
  );
}

function Section({ title, items, ...props }: { title: string; items: Reminder[] } & TickProps) {
  const open = items.filter((r) => !r.doneToday && !r.skippedToday).length;
  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.name}>{title}</Text>
        <Text style={styles.count}>{t('{n} offen', { n: open })}</Text>
      </View>
      <View style={styles.rows}>
        {items.map((r, i) => (
          <ManageButton key={r.id} items={props.menuOf(r)} label="Mehr zu diesem Habit" trigger={(openMenu) => <HabitRow r={r} line={i > 0} openMenu={openMenu} {...props} />} />
        ))}
      </View>
    </View>
  );
}

/** Wie die Zeile im Tag (DayList): die Fläche zum Antippen liegt als eigener Knopf hinter der Zeile, ••• darüber */
function HabitRow({ r, line, openMenu, onTick, desktop }: { r: Reminder; line: boolean; openMenu: () => void } & TickProps) {
  const [hover, setHover] = useState(false);
  const [hoverMore, setHoverMore] = useState(false);
  const [down, setDown] = useState(false);
  const paused = !!r.skippedToday;
  const quiet = r.doneToday || paused;
  const sub = paused ? `${goalText(r)} · ${t('heute Pause')}` : r.doneToday ? `${goalText(r)} · ${t('geschafft')}` : goalText(r);
  return (
    <View style={[styles.row, line && styles.rowLine, down && styles.pressed]}>
      <Pressable
        // Mit Pause heute öffnet Antippen das Menü: dort steht „Pause zurücknehmen“
        onPress={paused ? openMenu : () => onTick(r)}
        onLongPress={openMenu}
        delayLongPress={400}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        onHoverIn={desktop ? () => setHover(true) : undefined}
        onHoverOut={desktop ? () => setHover(false) : undefined}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: r.doneToday }}
        accessibilityLabel={t(r.doneToday ? '{name}: geschafft, tippen nimmt es zurück' : '{name}: heute geschafft', { name: capitalize(r.want) })}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.signCol}>
        <Sign sign={r.doneToday ? 'habitDone' : 'habit'} quiet={paused} />
      </View>
      <View pointerEvents="none" style={styles.body}>
        <Text noTranslate style={[styles.title, quiet && styles.quiet]}>
          {capitalize(r.want)}
        </Text>
        <Text noTranslate style={styles.sub}>
          {sub}
        </Text>
      </View>
      {desktop ? (
        <Pressable
          onPress={openMenu}
          hitSlop={8}
          onHoverIn={() => setHoverMore(true)}
          onHoverOut={() => setHoverMore(false)}
          accessibilityRole="button"
          accessibilityLabel={t('Mehr zu diesem Habit')}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, !hover && !hoverMore && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="more" color={color.text.primary} size={size.icon} />
        </Pressable>
      ) : null}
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
    // Wie ••• in der Zeile des Tags (DayList)
    more: { width: 34, height: text.bodyLarge.lineHeight, marginLeft: space[8], alignItems: 'center', justifyContent: 'center' },
    moreHidden: { opacity: 0 },
  }),
);
