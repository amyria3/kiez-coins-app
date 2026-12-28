import { Pressable, StyleSheet, View } from 'react-native';

import type { DayRow, DaySign, DayView } from '@kiezcoins/daten/data/dayRows';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { t } from '@kiezcoins/sprache/texts';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { Text } from '@kiezcoins/ui/components/T';
import { color, palette, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Tag als gewöhnliche Liste nach Uhrzeit (Blatt F, Maria 2026-12-28): Zeitspalte, feste Zeichenspalte, Titel bündig.
 * Vorbei und erledigt grau, die Linie mit der Uhrzeit vor `nowAt`. Zeichen: Termin ●, Aufgabe ○, Habit als Quadrat
 * (grün geschafft), verbundener Kalender gestrichelt.
 */
export function DayList({
  rows,
  nowAt,
  section,
  now,
  onOpen,
  onJoin,
  onTick,
}: {
  rows: DayRow[];
  nowAt: number | null;
  section?: DayView['section'];
  now: string;
  onOpen: (row: DayRow) => void;
  onJoin: (row: DayRow) => void;
  /** Abhaken und zurücknehmen, wie „Erledigt“ in KiezCoins; nur heute */
  onTick?: (row: DayRow) => void;
}) {
  const items: React.ReactNode[] = [];
  rows.forEach((row, i) => {
    if (i === nowAt) items.push(<NowLine key="now" time={now} />);
    if (section && i === section.at) items.push(<SectionHead key="section" label={section.kind === 'tomorrow' ? t('Morgen zu tun') : t('Ab {time}', { time: section.from ?? '' })} />);
    items.push(<Row key={row.key} row={row} line={i > 0 && i !== nowAt && i !== section?.at} onOpen={onOpen} onJoin={onJoin} onTick={onTick} />);
  });
  if (nowAt !== null && nowAt >= rows.length) items.push(<NowLine key="now" time={now} />);
  return <View>{items}</View>;
}

/** „Morgen zu tun“ oder „Ab 08:00“ (Blatt M): Überschrift über Offenem, das jetzt nicht eingeschoben wird */
function SectionHead({ label }: { label: string }) {
  return (
    <View style={styles.section} accessibilityRole="header">
      <Text noTranslate style={styles.sectionLabel}>
        {label}
      </Text>
    </View>
  );
}

function NowLine({ time }: { time: string }) {
  return (
    <View style={styles.now} accessibilityLabel={t('Jetzt, {time}', { time })}>
      <Text noTranslate style={[styles.time, styles.nowTime]}>
        {time}
      </Text>
      <View style={styles.nowLine} />
    </View>
  );
}

/** Abhakbar: Aufgaben und Habits, eigene und aus Gruppen; Termine, Verbundenes und Gemerktes nicht */
export const tickable = (row: DayRow) =>
  (row.source === 'reminder' || row.source === 'group') && row.sign !== 'termin' && !row.cancelled && row.group?.myAnswer !== 'no';

function Row({ row, line, onOpen, onJoin, onTick }: { row: DayRow; line: boolean; onOpen: (row: DayRow) => void; onJoin: (row: DayRow) => void; onTick?: (row: DayRow) => void }) {
  const quiet = row.past || !!row.waiting;
  const ink = quiet ? color.text.secondary : color.text.primary;
  // Verbundene und gemerkte Termine lassen sich hier nur lesen
  const opens = row.source === 'reminder' || row.source === 'group';
  return (
    <Pressable
      onPress={opens ? () => onOpen(row) : undefined}
      disabled={!opens}
      accessibilityRole={opens ? 'button' : undefined}
      style={({ pressed }) => [styles.row, line && styles.rowLine, pressed && styles.pressed]}
    >
      <View style={styles.timeCol}>
        {row.until ? (
          <Text style={[styles.time, styles.until]}>bis</Text>
        ) : null}
        {row.time ? (
          <Text noTranslate style={[styles.time, { color: quiet ? color.text.secondary : color.text.primary }]}>
            {row.time}
          </Text>
        ) : null}
      </View>
      {onTick && tickable(row) ? (
        <Pressable
          onPress={() => onTick(row)}
          hitSlop={12}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: !!row.done }}
          accessibilityLabel={t(row.done ? '{name}: erledigt, tippen nimmt es zurück' : '{name}: erledigt', { name: row.title })}
          style={styles.signCol}
        >
          <Sign sign={row.done && row.sign === 'aufgabe' ? 'aufgabeDone' : row.sign} quiet={quiet && !row.done} />
        </Pressable>
      ) : (
        <View style={styles.signCol}>
          <Sign sign={row.sign} quiet={quiet} />
        </View>
      )}
      <View style={styles.body}>
        <Text noTranslate style={[styles.title, { color: ink }, row.cancelled && styles.struck]}>
          {capitalize(row.title)}
        </Text>
        {subOf(row) ? (
          <Text noTranslate style={styles.sub}>
            {subOf(row)}
          </Text>
        ) : null}
      </View>
      {row.group?.myAnswer === 'open' && !quiet ? (
        <View style={styles.trail}>
          <Pill label="Bin dabei" small onPress={() => onJoin(row)} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Zweite Zeile: woher und wo, Ende, Art */
function subOf(row: DayRow): string {
  const parts: string[] = [];
  if (row.cancelled) parts.push(t('Abgesagt'));
  if (row.group?.myAnswer === 'no') parts.push(t('Du kannst nicht'));
  if (row.overdue) parts.push(t('Überfällig'));
  if (row.sign === 'habit' || row.sign === 'habitDone') parts.push(row.sign === 'habitDone' ? `${t('Habit')} · ${t('geschafft')}` : t('Habit'));
  // Was abends stehen bleibt oder wartet, sagt, warum: jeden Tag, noch so oft diese Woche, Frist (Blatt M)
  const settled = !row.inserted && !row.time && !row.past;
  if (settled && row.habit && row.sign === 'habit')
    parts.push(row.habit.left !== undefined ? t('diese Woche noch {n}-mal', { n: row.habit.left }) : row.habit.daily ? t('jeden Tag') : '');
  if (settled && !row.habit && row.source === 'reminder' && !row.place) parts.push(row.deadline ? t('Aufgabe mit Frist') : t('Aufgabe'));
  if (row.group) parts.push(row.group.name);
  if (row.calendar) parts.push(row.calendar);
  if (row.allDay) parts.push(t('ganztägig'));
  if (row.place) parts.push(row.place);
  else if (row.group?.byName) parts.push(t('von {name}', { name: row.group.byName }));
  if (row.endTime) parts.push(t('bis {time}', { time: row.endTime }));
  if (row.inserted) parts.push(t('eingeschoben'));
  if (row.fits) parts.push(row.fits === 'early' ? t('passt auch früh') : t('passt auch spät'));
  return parts.filter(Boolean).join(' · ');
}

const SIGN = 10;

/** Zeichen der festen Spalte, auch in Stapel und Habits */
export function Sign({ sign, quiet }: { sign: DaySign | 'aufgabeDone'; quiet: boolean }) {
  const ink = quiet ? color.text.secondary : color.text.primary;
  if (sign === 'termin') return <View style={[styles.dot, { backgroundColor: ink }]} />;
  if (sign === 'aufgabe') return <View style={[styles.dot, styles.ring, { borderColor: ink }]} />;
  // Gemerkt: in der Farbe der Schaufenster-Karten, mit Rand, damit es auf hellem Grund steht
  if (sign === 'saved') return <View style={[styles.dot, styles.ring, { borderColor: ink, backgroundColor: color.routine.showcase }]} />;
  if (sign === 'linked') return <View style={[styles.dot, styles.ring, styles.dashed, { borderColor: ink }]} />;
  // Abgehakte Aufgabe: grün wie das geschaffte Habit, rund wie die Aufgabe
  if (sign === 'aufgabeDone') return <View style={[styles.dot, { backgroundColor: palette.green }]} />;
  if (sign === 'habitDone') return <View style={[styles.square, { backgroundColor: palette.green }]} />;
  return <View style={[styles.square, styles.ring, { borderColor: ink }]} />;
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[12] },
    section: { paddingTop: space[24], paddingBottom: space[8], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
    sectionLabel: { ...text.body, color: color.text.primary },
    rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline },
    pressed: { opacity: 0.6 },
    timeCol: { width: 64, paddingTop: 2 },
    time: { ...text.meta, color: color.text.primary },
    until: { color: color.text.secondary },
    signCol: { width: 18, height: text.bodyLarge.lineHeight, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    title: { ...text.bodyLarge },
    struck: { textDecorationLine: 'line-through' },
    sub: { ...text.small, color: color.text.secondary },
    trail: { marginLeft: space[12], alignSelf: 'center' },
    dot: { width: SIGN, height: SIGN, borderRadius: SIGN / 2 },
    square: { width: SIGN, height: SIGN, borderRadius: 2 },
    ring: { borderWidth: 1.5 },
    dashed: { borderStyle: 'dashed' },
    now: { flexDirection: 'row', alignItems: 'center', height: 16, marginVertical: -8, zIndex: 1 },
    nowTime: { marginRight: space[8] },
    nowLine: { flex: 1, height: 2, backgroundColor: color.text.primary },
  }),
);
