import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { HabitCell, HabitDays } from '@kiezcoins/daten/data/habits';
import { habitCount, habitRow, habitsToTick } from '@kiezcoins/daten/data/habits';
import { monthBar, monthShare } from '@kiezcoins/daten/data/monthStats';
import { breakCounts, type BreakReason } from '@kiezcoins/daten/data/breaks';
import { capitalize, isoWeekday, localDate, pausedToday } from '@kiezcoins/daten/data/reminderDates';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { challengeText, goalText } from '@kiezcoins/daten/data/reminderText';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { t } from '@kiezcoins/sprache/texts';
import { ManageButton, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { splitEdit } from '@kiezcoins/ui/lib/actions';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Tap } from '@kiezcoins/ui/components/Tap';
import { useHoldMenu } from '@kiezcoins/ui/lib/holdMenu';
import { Text } from '@kiezcoins/ui/components/T';
import { color, font, palette, radius, size, space, text, themed, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';
import { HotSign, LIFTED, TickPopScope, useTickOpen, useTickPop } from './TickPop';
import { LeftLine, ROW_INSET, PickBox, PickSpace, pickClick, useKeyFocus, type Selection } from './Pick';

/** Zusatz in der Zeile, wenn heute krank, Reise oder Besuch ist */
const BREAK_TODAY: Record<BreakReason, string> = { sick: 'heute krank', travel: 'auf Reise', plans: 'Besuch und Pläne' };

type TickProps = { onTick: (r: Reminder) => void; onOpen: (r: Reminder) => void; menuOf: (r: Reminder) => ActionItem[]; desktop: boolean; pick?: Selection };

/**
 * Habits zum Abhaken (Blatt H): „Heute“ und „Diese Woche noch“. Das Quadrat antippen heißt geschafft, noch einmal nimmt
 * es zurück; die Zeile antippen öffnet das Habit (wie im Tag: Zeichen hakt ab, Titel öffnet). Gedrückt halten (am Desktop auch ••• beim Darüberfahren) öffnet das Menü: Heute geschafft, Ich bin heute
 * krank, Pausentag, Bearbeiten. Ein Habit mit Pause steht blass da und zählt nicht als verpasst.
 */
export function HabitList({ list, now, ...props }: { list: Reminder[]; now: Date } & TickProps) {
  const { today, week } = habitsToTick(list, now);
  if (!today.length && !week.length) return <Text style={styles.empty}>Heute steht kein Habit an.</Text>;
  return (
    <TickPopScope style={styles.all}>
      {today.length ? <Section title="Heute" items={today} {...props} /> : null}
      {week.length ? <Section title="Diese Woche noch" items={week} {...props} /> : null}
    </TickPopScope>
  );
}

function Section({ title, items, ...props }: { title: string; items: Reminder[] } & TickProps) {
  const open = items.filter((r) => !r.doneToday && !pausedToday(r)).length;
  // Zeile mit offenem Kasten zum Abhaken: sie und ihr Abschnitt liegen über den folgenden
  const tickOpen = useTickOpen();
  return (
    <View style={items.some((r) => r.id === tickOpen) ? LIFTED : undefined}>
      <View style={styles.head}>
        <Text style={styles.name}>{title}</Text>
        <Text style={styles.count}>{t('{n} offen', { n: open })}</Text>
      </View>
      <View style={styles.rows}>
        {items.map((r, i) => {
          const how = props.pick?.left.get(r.id);
          if (how) return <LeftLine key={r.id} how={how} name={capitalize(r.want)} line={i > 0} indent={props.desktop} onUndo={() => props.pick!.restore({ key: r.id, id: r.id })} />;
          // Am Desktop steht „Bearbeiten“ als Stift neben ••• wie im Tag (`splitEdit`), nicht noch einmal im Menü
          const { edit, menu } = props.desktop ? splitEdit(props.menuOf(r)) : { edit: undefined, menu: props.menuOf(r) };
          return <ManageButton key={r.id} items={menu} style={tickOpen === r.id ? LIFTED : undefined} label="Mehr zu diesem Habit" trigger={(openMenu) => <HabitRow r={r} line={i > 0} openMenu={openMenu} edit={edit} menu={menu} {...props} />} />;
        })}
      </View>
    </View>
  );
}

/** Wie die Zeile im Tag (DayList): die Fläche zum Antippen liegt als eigener Knopf hinter der Zeile, ••• darüber */
function HabitRow({ r, line, openMenu, onTick, onOpen, desktop, pick, edit, menu }: { r: Reminder; line: boolean; openMenu: () => void; edit?: ActionItem; menu: ActionItem[] } & TickProps) {
  const [hoverSign, setHoverSign] = useState(false);
  const [hover, setHover] = useState(false);
  const [hoverMore, setHoverMore] = useState(false);
  const [hoverPick, setHoverPick] = useState(false);
  const [hoverEdit, setHoverEdit] = useState(false);
  const keyFocus = useKeyFocus();
  const shown = hover || hoverMore || hoverPick || hoverEdit;
  // Auswählen am Desktop wie im Tag (Pick.tsx); hier ist jede Zeile ein Habit
  const item = { key: r.id, id: r.id };
  const can = desktop && !!pick?.can(item);
  const selected = can && pick!.keys.has(r.id);
  const picking = !!pick?.keys.size;
  const pickThis = can ? (how: 'toggle' | 'range') => pick!.pick(item, how) : undefined;
  const [down, setDown] = useState(false);
  const hold = useHoldMenu(openMenu);
  const paused = pausedToday(r);
  const quiet = r.doneToday || paused;
  // Abhaken wie im Tag: „Heute geschafft“ und „Pausentag“, wenn das ••• ihn anbietet
  const tick = useTickPop({ id: r.id, done: r.doneToday, onTick: paused ? undefined : () => onTick(r), menu, second: 'pauseDay' });
  // Geschafft geht vor: wer trotz Reise geübt hat, sieht das
  // Me-Challenge nennt ihren Tag statt der Häufigkeit (Blatt H: „Me-Challenge, Tag 12 von 30“)
  const goal = challengeText(r) ?? goalText(r);
  const sub = r.doneToday ? `${goal} · ${t('geschafft')}` : paused ? `${goal} · ${t(r.breakToday ? BREAK_TODAY[r.breakToday] : 'heute Pause')}` : goal;
  return (
    <View style={[styles.row, line && styles.rowLine, selected && styles.selected, down && styles.pressed]}>
      <Tap
        onPress={(e) => {
          if (desktop && pickClick(e, picking, pickThis)) return;
          onOpen(r);
        }}
        onLongPress={hold.onLongPress}
        delayLongPress={400}
        onPressIn={() => setDown(true)}
        onPressOut={(e) => {
          setDown(false);
          hold.onPressOut?.(e);
        }}
        onHoverIn={desktop ? () => setHover(true) : undefined}
        onHoverOut={desktop ? () => setHover(false) : undefined}
        accessibilityRole="button"
        accessibilityLabel={capitalize(r.want)}
        onFocus={keyFocus.onFocus}
        onBlur={keyFocus.onBlur}
        style={[StyleSheet.absoluteFill, keyFocus.ring]}
      />
      {desktop && pick ? pickThis ? <PickBox shown={shown || picking || selected} selected={selected} name={capitalize(r.want)} pick={pickThis} onHover={setHoverPick} /> : <PickSpace /> : null}
      <Tap
        {...tick.sign(desktop, setHoverSign)}
        // Mit Pause heute öffnet das Quadrat das Menü: dort steht „Pause zurücknehmen“
        {...(paused ? { onPress: openMenu } : {})}
        hitSlop={12}
        accessibilityLabel={t(r.doneToday ? '{name}: geschafft, tippen nimmt es zurück' : '{name}: heute geschafft', { name: capitalize(r.want) })}
        style={styles.signCol}
      >
        {(hoverSign || tick.open) && !r.doneToday && !paused ? <HotSign square /> : <Sign sign={r.doneToday ? 'habitDone' : 'habit'} quiet={paused} />}
      </Tap>
      {tick.node}
      <View pointerEvents="none" style={styles.body}>
        <Text noTranslate style={[styles.title, quiet && styles.quiet]}>
          {capitalize(r.want)}
        </Text>
        <Text noTranslate style={styles.sub}>
          {sub}
        </Text>
      </View>
      {desktop && edit ? (
        <Pressable
          // Wie ein Klick auf den Eintrag (Regel Stift neben •••, Maria Arkadieff, 2026-12-30)
          onPress={() => onOpen(r)}
          hitSlop={8}
          onHoverIn={() => setHoverEdit(true)}
          onHoverOut={() => setHoverEdit(false)}
          accessibilityRole="button"
          accessibilityLabel={t('{name} bearbeiten', { name: capitalize(r.want) })}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, !shown && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="pencil" color={color.text.primary} size={size.icon} />
        </Pressable>
      ) : null}
      {desktop ? (
        <Pressable
          onPress={openMenu}
          hitSlop={8}
          onHoverIn={() => setHoverMore(true)}
          onHoverOut={() => setHoverMore(false)}
          accessibilityRole="button"
          accessibilityLabel={t('Mehr zu diesem Habit')}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, edit && styles.moreAfterEdit, !shown && !focused && styles.moreHidden, pressed && styles.pressed]}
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
          {days.map((day, i) => {
            const [y, m, d] = day.split('-').map(Number);
            // Heute (die letzte Spalte) halbfett und dunkel wie im Entwurf
            return (
              <Text key={day} noTranslate style={[styles.dayLetter, i === days.length - 1 && styles.today]}>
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
            <Tap key={r.id} onPress={() => onOpen(r)} accessibilityRole="button" style={({ pressed }) => [styles.row, styles.statRow, i > 0 && styles.rowLine, pressed && styles.pressed]}>
              <View style={styles.statBody}>
                <Text noTranslate numberOfLines={1} style={styles.title}>
                  {capitalize(r.want)}
                </Text>
                <Text noTranslate numberOfLines={1} style={styles.sub}>
                  {`${ruleText(r)} · ${t('{done} von {goal}', { done, goal: of })}`}
                </Text>
              </View>
              <HabitWeek row={row} days={days} label={t('{done} von {goal}', { done, goal: of })} />
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Stats · Monat in Zahlen (Blatt H): oben drei Zahlen, im laufenden Monat dann die letzten 7 Tage, unten je Habit ein
 * Balken über den Monat, Grün geschafft, Rot verpasst, Grau Pause. Antippen öffnet das Habit, abgehakt wird hier nicht.
 */
export function MonthStats({
  habits,
  days,
  month,
  now,
  onOpen,
  week,
}: {
  habits: Reminder[];
  days: string[];
  month: { habitDays: HabitDays; tasksDone: number; events: number } | null;
  now: Date;
  onOpen: (r: Reminder) => void;
  week: ReactNode;
}) {
  const bars = month ? habits.map((r) => ({ r, bar: monthBar(r, days, month.habitDays, now) })).filter(({ bar }) => bar.of > 0) : [];
  const share = monthShare(bars.map((b) => b.bar));
  // Pausen getrennt gezählt (Maria, 2026-12-29: „in der Statistik muss das getrennt gezählt werden“): krank, Reise und
  // Besuch als Tage für alle Habits, Pausentage je genommenem Tag. Nur Gründe mit mindestens einem Tag.
  const today = localDate(now);
  const reasons = month ? breakCounts(month.habitDays.breaks ?? [], days, today) : null;
  const pauseDays = month ? [...month.habitDays.skipped.values()].reduce((n, set) => n + [...set].filter((d) => days.includes(d) && d <= today).length, 0) : 0;
  const pauses = reasons
    ? [
        { label: 'Krank', n: reasons.sick },
        { label: 'Auf Reise', n: reasons.travel },
        { label: 'Besuch und Pläne', n: reasons.plans },
        { label: 'Pausentage', n: pauseDays },
      ].filter((p) => p.n > 0)
    : [];
  return (
    <View style={styles.all}>
      <View style={styles.tiles}>
        {[
          { n: month ? (share === null ? '–' : `${share} %`) : ' ', label: t('Habits geschafft') },
          { n: month ? String(month.tasksDone) : ' ', label: t('Aufgaben erledigt') },
          { n: month ? String(month.events) : ' ', label: t('Termine') },
        ].map(({ n, label }) => (
          <View key={label} style={styles.tile}>
            <Text noTranslate style={styles.tileNumber}>
              {n}
            </Text>
            <Text noTranslate style={styles.sub}>
              {label}
            </Text>
          </View>
        ))}
      </View>
      {week}
      {month && !bars.length && !week ? <Text style={styles.empty}>In diesem Monat gab es noch kein Habit.</Text> : null}
      {bars.length ? (
        <View>
          <View style={styles.head}>
            <Text style={styles.name}>Habits</Text>
          </View>
          <View style={styles.rows}>
            {bars.map(({ r, bar }, i) => (
              <Tap key={r.id} onPress={() => onOpen(r)} accessibilityRole="button" style={({ pressed }) => [styles.barRow, i > 0 && styles.rowLine, pressed && styles.pressed]}>
                <View style={styles.barHead}>
                  <Text noTranslate numberOfLines={1} style={[styles.barName, styles.grow]}>
                    {capitalize(r.want)}
                  </Text>
                  <Text noTranslate style={styles.count}>
                    {t('{done} von {goal}', { done: bar.done, goal: bar.of })}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View style={{ flex: bar.done, backgroundColor: palette.green }} />
                  <View style={{ flex: bar.missed, backgroundColor: palette.red }} />
                  <View style={{ flex: bar.pause, backgroundColor: color.line.section }} />
                  <View style={{ flex: Math.max(0, bar.of - bar.done - bar.missed - bar.pause) }} />
                </View>
              </Tap>
            ))}
          </View>
        </View>
      ) : null}
      {pauses.length ? (
        <View>
          <View style={styles.head}>
            <Text style={styles.name}>Pausen</Text>
          </View>
          <View style={styles.rows}>
            {pauses.map(({ label, n }, i) => (
              <View key={label} style={[styles.barRow, styles.barHead, i > 0 && styles.rowLine]}>
                <Text style={[styles.barName, styles.grow]}>{label}</Text>
                <Text noTranslate style={styles.count}>
                  {t(n === 1 ? '1 Tag' : '{n} Tage', { n })}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** In Stats ohne Uhrzeit wie im Entwurf („jeden Tag · 4 von 6“), damit die Zeile neben den Feldern Platz hat */
const ruleText = (r: Reminder) =>
  r.perWeek ? goalText(r) : r.weekdays?.length === 7 ? t('Jeden Tag') : (r.weekdays ?? []).map(weekdayShort).join(', ');

/** Die Reihe der letzten Tage: Stats und das geöffnete Habit (Blatt H) zeigen dieselben Felder */
export function HabitWeek({ row, days, label }: { row: HabitCell[]; days: string[]; label: string }) {
  return (
    <View style={styles.cells} accessibilityLabel={label}>
      {row.map((cell, n) => (
        <View key={days[n]} style={[styles.cell, cellStyle(cell)]} />
      ))}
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
          : { borderWidth: 1, borderStyle: 'dashed' as const, borderColor: color.line.section };

// Wie im Entwurf (Blatt H): Felder 22, Rundung 6, Abstand 6, freie Tage gestrichelt
const CELL = 22;

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[32] },
    head: { flexDirection: 'row', alignItems: 'baseline', gap: space[8], paddingBottom: space[12], paddingHorizontal: ROW_INSET },
    grow: { flex: 1 },
    name: { ...text.cardTitle, color: color.text.primary },
    count: { ...text.body, color: color.text.secondary },
    rows: { borderTopWidth: 1, borderTopColor: color.line.hairline, borderBottomWidth: 1, borderBottomColor: color.line.hairline },
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[12], paddingHorizontal: ROW_INSET },
    statRow: { alignItems: 'center', gap: space[12] },
    rowLine: { borderTopWidth: 1, borderTopColor: color.line.hairline },
    pressed: { opacity: 0.6 },
    signCol: { width: 18, height: text.bodyLarge.lineHeight, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    statBody: { flex: 1, minWidth: 0, gap: space[4] },
    title: { ...text.bodyLarge, color: color.text.primary },
    quiet: { color: color.text.secondary },
    sub: { ...text.small, color: color.text.secondary },
    cells: { flexDirection: 'row', gap: 6 },
    dayLetter: { ...text.caption, color: color.text.secondary, width: CELL, textAlign: 'center' },
    today: { fontFamily: font.medium, color: color.text.primary },
    cell: { width: CELL, height: CELL, borderRadius: 6 },
    empty: { ...text.body, color: color.text.secondary, paddingVertical: space[16] },
    // Monat in Zahlen: drei Kacheln wie im Entwurf (Fläche, Rundung 16, Zahl groß, Beschriftung klein)
    tiles: { flexDirection: 'row', gap: space[12] },
    tile: { flex: 1, minWidth: 0, backgroundColor: color.bg.surface, borderRadius: radius.xl, paddingVertical: 14, paddingHorizontal: space[16] },
    tileNumber: { ...text.headline, color: color.text.primary },
    barRow: { paddingVertical: space[12] },
    barHead: { flexDirection: 'row', alignItems: 'baseline', gap: space[8] },
    barName: { ...text.body, color: color.text.primary },
    track: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: space[8], backgroundColor: withAlpha(color.text.primary, 0.07) },
    // Wie ••• in der Zeile des Tags (DayList)
    more: { width: 34, height: text.bodyLarge.lineHeight, marginLeft: space[8], alignItems: 'center', justifyContent: 'center' },
    moreHidden: { opacity: 0 },
    moreAfterEdit: { marginLeft: 0 },
    // Spalte des Kästchens vorn, sobald Auswählen geht (wie im Tag); ausgewählt Textmarker, 8 über die Kanten
    selected: { backgroundColor: color.selection.fill },
  }),
);
