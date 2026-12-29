import { Pressable, StyleSheet, View } from 'react-native';

import type { DayRow } from '@kiezcoins/daten/data/dayRows';
import type { Grid, GridDay, GridItem } from '@kiezcoins/daten/data/gridDays';
import { capitalize, isoWeekday } from '@kiezcoins/daten/data/reminderDates';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { t } from '@kiezcoins/sprache/texts';
import { Text } from '@kiezcoins/ui/components/T';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { color, palette, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/** Höhe einer Stunde */
const HOUR = 48;
/** Spalte mit den Stunden links */
const GUTTER = 28;
/** Leere Tage schrumpfen (Maria, 2026-12-28) */
const EMPTY_DAY = 32;
const EMPTY_DAY_WIDE = 56;

/**
 * 3 Tage und Woche im Raster (Blatt F, Maria 2026-12-28): Stunden links, je Tag eine Spalte, leere Tage schmal. Kästen
 * in der Zeichensprache der Liste: Termin mit Rand, verbundener Kalender gestrichelt, Eingeschobenes gestrichelt grau,
 * gemerkt in der Farbe der Schaufenster-Karten, Vorbei grau. Fristen sind eine Linie mit „bis …“.
 */
export function TimeGrid({ grid, today, compact, wide, onOpen }: { grid: Grid; today: string; compact: boolean; wide: boolean; onOpen: (row: DayRow) => void }) {
  const hours = Array.from({ length: grid.lastHour - grid.firstHour + 1 }, (_, i) => grid.firstHour + i);
  const height = (grid.lastHour - grid.firstHour) * HOUR;
  const top = (minute: number) => ((minute - grid.firstHour * 60) / 60) * HOUR;
  const hasAllDay = grid.days.some((d) => d.allDay.length || d.more);
  return (
    <View>
      <View style={styles.headRow}>
        <View style={{ width: GUTTER }} />
        {grid.days.map((d) => (
          <View key={d.day} style={[styles.headCell, widthOf(d, wide)]}>
            <DayHead day={d.day} today={d.day === today} compact={compact} empty={d.empty} />
          </View>
        ))}
      </View>
      {hasAllDay ? (
        <View style={styles.headRow}>
          <View style={{ width: GUTTER }} />
          {grid.days.map((d) => (
            <View key={d.day} style={[styles.allDayCell, widthOf(d, wide)]}>
              {d.allDay.map((row) => (
                <Text key={row.key} noTranslate numberOfLines={1} style={[styles.allDay, row.past && styles.quiet]}>
                  {capitalize(row.title)}
                </Text>
              ))}
              {d.more ? (
                <Text noTranslate numberOfLines={1} style={styles.more}>
                  {t('+{count} ohne Uhrzeit', { count: String(d.more) })}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={[styles.body, { height: height + space[8] }]}>
        <View style={{ width: GUTTER }}>
          {hours.map((h) => (
            <Text key={h} noTranslate style={[styles.hour, { top: top(h * 60) - 7 }]}>
              {h}
            </Text>
          ))}
        </View>
        {/* Stundenlinien über alle Tage */}
        <View pointerEvents="none" style={[styles.lines, { left: GUTTER }]}>
          {hours.map((h) => (
            <View key={h} style={[styles.hourLine, { top: top(h * 60) }]} />
          ))}
        </View>
        {grid.days.map((d, n) => (
          <View key={d.day} style={[styles.column, widthOf(d, wide), n > 0 && styles.columnLine]}>
            {/* Andere haben keine Zeit (Blatt F): blasse Fläche hinter den Einträgen, Name oben in der Fläche */}
            {d.busy.map((b) => (
              <View
                key={`${b.name}:${b.start}`}
                pointerEvents="none"
                style={[styles.busy, { top: top(b.start) + 1, height: Math.max(((b.end - b.start) / 60) * HOUR - 2, 20) }]}
              >
                <Text noTranslate numberOfLines={1} style={styles.busyLabel}>
                  {compact ? b.name : b.title ? t('{name}: {title}', { name: b.name, title: b.title }) : t('{name} hat keine Zeit', { name: b.name })}
                </Text>
              </View>
            ))}
            {d.items.map((item) => (
              <Box key={item.row.key} item={item} top={top(item.start)} height={((item.end - item.start) / 60) * HOUR} compact={compact} onOpen={onOpen} />
            ))}
            {d.deadlines.map(({ row, at }) => (
              <Deadline key={row.key} row={row} top={top(at)} compact={compact} />
            ))}
            {grid.nowAt?.day === d.day ? (
              <View pointerEvents="none" style={[styles.now, { top: top(grid.nowAt.minute) - 1 }]} accessibilityLabel={t('Jetzt')}>
                <View style={styles.nowDot} />
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const widthOf = (d: GridDay, wide: boolean) => (d.empty ? { width: wide ? EMPTY_DAY_WIDE : EMPTY_DAY } : { flex: 1, minWidth: 0 });

/** „Mo 28.“; leerer Tag nur die Zahl, Woche am Handy untereinander */
function DayHead({ day, today, compact, empty }: { day: string; today: boolean; compact: boolean; empty: boolean }) {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = weekdayShort(isoWeekday(new Date(y, m - 1, d)));
  return (
    <View style={[styles.head, compact && styles.headCompact]}>
      {empty && !compact ? null : (
        <Text noTranslate numberOfLines={1} style={styles.weekday}>
          {weekday}
        </Text>
      )}
      <View style={today ? styles.todayMark : undefined}>
        <Text noTranslate style={[styles.date, empty && styles.dateEmpty, today && styles.dateToday]}>{`${d}.`}</Text>
      </View>
    </View>
  );
}

function Box({ item, top, height, compact, onOpen }: { item: GridItem; top: number; height: number; compact: boolean; onOpen: (row: DayRow) => void }) {
  const { row } = item;
  const opens = row.source === 'reminder' || row.source === 'group';
  const quiet = row.past;
  const dashed = row.sign === 'linked' || row.inserted;
  const hhmm = `${String(Math.floor(item.start / 60)).padStart(2, '0')}:${String(item.start % 60).padStart(2, '0')}`;
  const meta = [row.inserted ? hhmm : row.time, row.group?.name ?? (row.source === 'saved' ? row.calendar : undefined)].filter(Boolean).join(' · ');
  const width = `${100 / item.lanes}%` as const;
  const short = height < 44;
  const lines = Math.max(1, Math.floor((height - 8) / (compact ? 15 : 19)) - (compact ? 0 : 1));
  return (
    <Pressable
      onPress={opens ? () => onOpen(row) : undefined}
      disabled={!opens}
      accessibilityRole={opens ? 'button' : undefined}
      accessibilityLabel={[row.time, row.title, row.cancelled ? t('Abgesagt') : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.box,
        { top: top + 1, height: Math.max(height - 2, 20), left: `${(100 / item.lanes) * item.lane}%`, width },
        compact && styles.boxCompact,
        short && !compact && styles.boxShort,
        dashed && styles.dashed,
        row.inserted && styles.inserted,
        row.source === 'saved' && styles.saved,
        quiet && styles.boxQuiet,
        pressed && styles.pressed,
      ]}
    >
      {compact ? (
        <Text noTranslate numberOfLines={lines} style={[styles.titleCompact, quiet && styles.quiet, row.cancelled && styles.struck]}>
          {capitalize(row.title)}
        </Text>
      ) : short ? (
        // Zu niedrig für zwei Zeilen: Zeit und Titel in einer
        <Text noTranslate numberOfLines={1} style={[styles.titleShort, quiet && styles.quiet]}>
          <Text noTranslate style={[styles.meta, quiet && styles.quiet]}>{`${meta}  `}</Text>
          <Text noTranslate style={row.cancelled && styles.struck}>{capitalize(row.title)}</Text>
        </Text>
      ) : (
        <>
          <Text noTranslate numberOfLines={1} style={[styles.meta, quiet && styles.quiet, row.inserted && styles.metaSuggested]}>
            {meta}
          </Text>
          {row.inserted ? (
            // Zeichen „Vorschlag“ aus der Legende von Blatt F: Fragezeichen im Kreis
            <View style={styles.suggestMark}>
              <Icon name="questionmark" size={10} color={color.text.secondary} />
            </View>
          ) : null}
          <Text noTranslate numberOfLines={lines} style={[styles.title, quiet && styles.quiet, row.cancelled && styles.struck]}>
            {capitalize(row.title)}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** Frist: Linie zur Uhrzeit, darunter „bis 18:00 Steuer abgeben“; das Zeichen ○ wie in der Liste */
function Deadline({ row, top, compact }: { row: DayRow; top: number; compact: boolean }) {
  const ink = row.past ? color.text.secondary : color.text.primary;
  return (
    <View pointerEvents="none" style={[styles.deadline, { top: top - 1 }]}>
      <View style={[styles.deadlineLine, { backgroundColor: ink }]} />
      <View style={styles.deadlineLabel}>
        {/* Sehr wichtige Frist: roter Punkt statt ○ (Blatt F, Maria 2026-12-28: „einfach roten Punkt“) */}
        <View style={row.important && !row.past ? styles.importantDot : [styles.ring, { borderColor: ink }]} />
        <Text noTranslate numberOfLines={1} style={[styles.small, { color: ink }]}>
          {compact ? t('bis {time}', { time: row.time ?? '' }) : `${t('bis {time}', { time: row.time ?? '' })} ${capitalize(row.title)}`}
        </Text>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    headRow: { flexDirection: 'row' },
    headCell: { paddingBottom: space[8] },
    head: { flexDirection: 'row', alignItems: 'baseline', gap: space[4], paddingHorizontal: space[4] },
    headCompact: { flexDirection: 'column', alignItems: 'center', gap: 0, paddingHorizontal: 0 },
    weekday: { ...text.small, color: color.text.secondary },
    date: { ...text.bodyStrong, color: color.text.primary },
    dateEmpty: { ...text.small, color: color.text.secondary },
    // Heute wie mit Textmarker (Entwürfe A–F: Gelb nur für „heute“), Farbe der Markierung in jedem Look lesbar
    todayMark: { backgroundColor: color.selection.fill, borderRadius: 4, paddingHorizontal: space[4] },
    dateToday: { color: color.selection.text },
    allDayCell: { paddingHorizontal: 2, paddingBottom: space[4], gap: 2 },
    allDay: { ...text.caption, color: color.text.primary, backgroundColor: color.bg.surface, borderRadius: 4, paddingHorizontal: space[4], overflow: 'hidden' },
    body: { flexDirection: 'row' },
    hour: { ...text.meta, color: color.text.secondary, position: 'absolute', left: 0 },
    lines: { position: 'absolute', top: 0, right: 0, bottom: 0 },
    hourLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: color.line.hairline },
    column: { position: 'relative' },
    columnLine: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: color.line.hairline },
    box: {
      position: 'absolute',
      paddingHorizontal: space[8],
      paddingVertical: space[4],
      borderWidth: 1.5,
      borderColor: color.text.primary,
      borderRadius: 6,
      backgroundColor: color.bg.surface,
      overflow: 'hidden',
      marginHorizontal: 2,
    },
    // Halbe Stunde ist 24 hoch: ohne Innenrand oben und unten und mit der Zeilenhöhe von `small` (17) passt eine Zeile
    // samt Unterlängen hinein. Vorher schnitt der Rahmen g, j und p ab (Maria, 2026-12-29).
    boxShort: { paddingVertical: 0, justifyContent: 'center' },
    boxCompact: { paddingHorizontal: 3, paddingVertical: 2, borderRadius: 4 },
    dashed: { borderStyle: 'dashed' },
    inserted: { borderColor: color.text.secondary },
    saved: { backgroundColor: color.routine.showcase },
    boxQuiet: { borderColor: color.text.secondary },
    pressed: { opacity: 0.6 },
    meta: { ...text.meta, color: color.text.primary, flexShrink: 1 },
    metaSuggested: { paddingRight: 22, color: color.text.secondary },
    suggestMark: { position: 'absolute', top: 5, right: 5, width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: color.text.secondary, alignItems: 'center', justifyContent: 'center' },
    more: { ...text.caption, color: color.text.secondary, paddingHorizontal: space[4] },
    title: { ...text.body, color: color.text.primary },
    titleShort: { ...text.small, color: color.text.primary },
    titleCompact: { ...text.caption, color: color.text.primary },
    quiet: { color: color.text.secondary },
    struck: { textDecorationLine: 'line-through' },
    small: { ...text.small },
    busy: { position: 'absolute', left: 2, right: 2, borderRadius: 6, backgroundColor: color.line.raised, paddingHorizontal: space[8], paddingTop: space[4] },
    busyLabel: { ...text.small, color: color.text.secondary },
    deadline: { position: 'absolute', left: 0, right: 0, zIndex: 1 },
    deadlineLine: { height: 2 },
    deadlineLabel: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingTop: 2, paddingLeft: 2, width: 400 },
    ring: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
    importantDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.red },
    now: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: color.text.primary, zIndex: 2 },
    nowDot: { position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: color.text.primary },
  }),
);
