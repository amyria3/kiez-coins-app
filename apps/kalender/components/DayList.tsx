import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DayRow, DaySign, DayView } from '@kiezcoins/daten/data/dayRows';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { clockOf } from '@kiezcoins/daten/data/suggestTimes';
import { leaveAt, travelOf, type Travel } from '@kiezcoins/daten/data/travel';
import { t } from '@kiezcoins/sprache/texts';
import { ManageButton, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { Text } from '@kiezcoins/ui/components/T';
import { color, font, palette, size, space, text, themed, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { Faces } from './CalendarSources';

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
  menuOf,
  desktop,
  travel,
  openedId,
}: {
  rows: DayRow[];
  nowAt: number | null;
  section?: DayView['section'];
  now: string;
  onOpen: (row: DayRow) => void;
  onJoin: (row: DayRow) => void;
  /** Abhaken und zurücknehmen, wie „Erledigt“ in KiezCoins; nur heute */
  onTick?: (row: DayRow) => void;
  /** Menü an der Zeile: Halten öffnet es, am Desktop auch ••• am Ende der Zeile, sichtbar beim Darüberfahren */
  menuOf?: (row: DayRow) => ActionItem[];
  desktop?: boolean;
  /** Fahrzeiten je Eintrag (`travelTimes.ts`): „Losfahren“ über dem Termin (Blatt F) */
  travel?: ReadonlyMap<string, Travel>;
  /** Eintrag, der am Desktop rechts offen ist */
  openedId?: string;
}) {
  const items: React.ReactNode[] = [];
  rows.forEach((row, i) => {
    if (i === nowAt) items.push(<NowLine key="now" time={now} />);
    if (section && i === section.at) items.push(<SectionHead key="section" label={SECTION[section.kind](section.from ?? '')} />);
    const way = travel ? travelOf(row, travel) : undefined;
    const line = i > 0 && i !== nowAt && i !== section?.at;
    // Unter einem Vorschlag ist die Linie gestrichelt: noch nicht fest (Blatt I)
    const dashed = line && !!rows[i - 1]?.suggestion;
    // Die Zeile „Losfahren“ gehört zum Termin darunter: Die Linie steht über ihr, nicht zwischen beiden
    if (way && row.time) items.push(<TravelLine key={`way:${row.key}`} time={row.time} travel={way} line={line} dashed={dashed} opened={!!openedId && row.id === openedId} />);
    items.push(<Row key={row.key} row={row} line={line && !way} dashed={dashed} onOpen={onOpen} onJoin={onJoin} onTick={onTick} menu={menuOf?.(row) ?? []} desktop={!!desktop} opened={!!openedId && row.id === openedId} afterWay={!!way} />);
  });
  if (nowAt !== null && nowAt >= rows.length) items.push(<NowLine key="now" time={now} />);
  return <View>{items}</View>;
}

const SECTION: Record<NonNullable<DayView['section']>['kind'], (from: string) => string> = {
  tomorrow: () => t('Morgen zu tun'),
  later: (time) => t('Ab {time}', { time }),
  // Ohne Vorschlag (Blatt I): nichts frei, heute nicht oder ausgeschaltet
  untimed: () => t('Ohne Uhrzeit'),
};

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

/** „Losgehen“ zu Fuß, sonst „Losfahren“ */
export const setOffText = (w: Travel) => (w.mode === 'walk' ? t('Losgehen') : t('Losfahren'));

/** Wie man hinkommt, für die Zeile „Losfahren“ und den Pfeil im Raster */
export const travelText = (w: Travel) => `${w.estimated ? t('ca. {count} Min.', { count: w.minutes }) : t('{count} Min.', { count: w.minutes })} ${t(MODE[w.mode])}`;
const MODE: Record<Travel['mode'], string> = { transit: 'mit Öffentlichen', bike: 'mit dem Rad', car: 'mit dem Auto', walk: 'zu Fuß' };

/** „12:12 Losfahren · 18 Min. mit Öffentlichen“ (Blatt F): leise Zeile direkt über dem Termin */
function TravelLine({ time, travel, line, dashed, opened }: { time: string; travel: Travel; line: boolean; dashed?: boolean; opened?: boolean }) {
  return (
    <View style={[styles.way, line && styles.rowLine, dashed && styles.dashedLine, opened && styles.opened, opened && styles.wayOpened]}>
      <View style={styles.timeCol}>
        <Text noTranslate style={[styles.time, styles.wayText]}>
          {leaveAt(time, travel.minutes)}
        </Text>
      </View>
      {/* Zeichen „Geschätzter Weg“ aus der Legende von Blatt F, wie im Raster */}
      <View style={styles.signCol}>
        <View style={styles.wayHook} />
      </View>
      <Text noTranslate style={[styles.wayLabel, styles.wayText]}>
        {setOffText(travel)} · {travelText(travel)}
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

/** Feste Termine (eigene, verbundene, gemerkte, aus Gruppen) mit Uhrzeit: Zeit fett (Maria Arkadieff, 2026-12-30: „feste termine fett“) */
const fixed = (row: DayRow) => !!row.time && !row.until && !row.suggestion && (row.sign === 'termin' || row.sign === 'linked' || row.sign === 'saved');

/** Abhakbar: Aufgaben und Habits, eigene und aus Gruppen; Termine, Verbundenes und Gemerktes nicht */
export const tickable = (row: DayRow) =>
  (row.source === 'reminder' || row.source === 'group') && row.sign !== 'termin' && !row.cancelled && row.group?.myAnswer !== 'no';

type RowProps = {
  row: DayRow;
  line: boolean;
  /** Linie darüber gestrichelt, weil darüber ein Vorschlag steht */
  dashed?: boolean;
  onOpen: (row: DayRow) => void;
  onJoin: (row: DayRow) => void;
  onTick?: (row: DayRow) => void;
  menu: ActionItem[];
  desktop: boolean;
  /** Am Desktop rechts geöffnet: Zeile hell hinterlegt wie in Blatt G */
  opened?: boolean;
  /** Steht unter „Losfahren“: beide teilen die helle Fläche ohne Überlappung */
  afterWay?: boolean;
};

/**
 * Menü an der Zeile (2026-12-29, Prüfung Kalender: absagen und löschen ging nicht): Halten öffnet es wie an den Karten
 * in KiezCoins, am Desktop zusätzlich ••• am Zeilenende, das beim Darüberfahren erscheint und seinen Platz immer hält,
 * damit die Titel nicht springen. Eine Zeile ohne Formular (verbundener Kalender) öffnet das Menü auch beim Tippen.
 */
function Row(props: RowProps) {
  if (!props.menu.length) return <RowBody {...props} />;
  return (
    <ManageButton
      items={props.menu}
      label="Mehr zu diesem Eintrag"
      trigger={(open) => <RowBody {...props} openMenu={open} />}
    />
  );
}

function RowBody({ row, line, dashed, onOpen, onJoin, onTick, desktop, opened, afterWay, openMenu }: RowProps & { openMenu?: () => void }) {
  const [hover, setHover] = useState(false);
  // Über ••• verlässt die Maus die Fläche dahinter; ••• bleibt trotzdem sichtbar
  const [hoverMore, setHoverMore] = useState(false);
  // Gedrückt wie bisher: die ganze Zeile wird blasser
  const [down, setDown] = useState(false);
  const quiet = row.past || !!row.waiting;
  const ink = quiet ? color.text.secondary : color.text.primary;
  // Verbundene und gemerkte Termine lassen sich hier nur lesen
  const opens = row.source === 'reminder' || row.source === 'group' || row.source === 'event';
  // Ein Vorschlag öffnet die Wahl, nicht das Formular (Blatt I: „Vorschlag antippen · von selbst ändert sich nichts“)
  const press = opens && !row.suggestion ? () => onOpen(row) : openMenu;
  // Haken, „Bin dabei“ und ••• sind eigene Knöpfe. Im Web wird jeder Pressable mit Rolle zu <button>, und ein Knopf
  // darf keinen Knopf enthalten (2026-12-29, Abgleich mit den Entwürfen). Deshalb liegt die Fläche, die den Eintrag
  // öffnet, als eigener Knopf hinter der Zeile; Zeit und Titel lassen Tippen zu ihr durch, die drei Knöpfe liegen darüber.
  return (
    <View style={[styles.row, line && styles.rowLine, line && dashed && styles.dashedLine, opened && styles.opened, opened && afterWay && styles.rowAfterWay, down && styles.pressed]}>
      <Pressable
        onPress={press}
        onLongPress={openMenu}
        delayLongPress={400}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        onHoverIn={desktop ? () => setHover(true) : undefined}
        onHoverOut={desktop ? () => setHover(false) : undefined}
        disabled={!press}
        accessibilityRole={press ? 'button' : undefined}
        accessibilityLabel={press ? capitalize(row.title) : undefined}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.timeCol}>
        {row.until ? (
          <Text style={[styles.time, styles.until]}>bis</Text>
        ) : null}
        {row.time ? (
          <Text noTranslate style={[styles.time, fixed(row) && styles.timeFixed, { color: quiet || row.suggestion ? color.text.secondary : color.text.primary }]}>
            {row.time}
          </Text>
        ) : null}
      </View>
      {row.suggestion ? (
        <View pointerEvents="none" style={styles.signCol}>
          <SuggestSign />
        </View>
      ) : onTick && tickable(row) ? (
        <Pressable
          onPress={() => onTick(row)}
          hitSlop={12}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: !!row.done }}
          accessibilityLabel={t(row.done ? '{name}: erledigt, tippen nimmt es zurück' : '{name}: erledigt', { name: row.title })}
          style={styles.signCol}
        >
          <Sign sign={row.done && row.sign === 'aufgabe' ? 'aufgabeDone' : row.sign} quiet={quiet && !row.done} important={row.important} />
        </Pressable>
      ) : (
        <View pointerEvents="none" style={styles.signCol}>
          <Sign sign={row.sign} quiet={quiet} important={row.important} />
        </View>
      )}
      <View pointerEvents="none" style={styles.body}>
        <Text noTranslate style={[styles.title, { color: ink }, row.cancelled && styles.struck]}>
          {capitalize(row.title)}
        </Text>
        {subOf(row) ? (
          <Text noTranslate style={styles.sub}>
            {subOf(row)}
          </Text>
        ) : null}
      </View>
      {/* Ist dabei (Blatt F): Dein Profilkreis wie in Deine Kalender */}
      {row.group?.me && !quiet ? (
        <View style={styles.trail}>
          <Faces people={[{ userId: 'me', handle: row.group.me }]} small />
        </View>
      ) : null}
      {row.group?.myAnswer === 'open' && !quiet ? (
        <View style={styles.trail}>
          <Pill label="Bin dabei" small onPress={() => onJoin(row)} />
        </View>
      ) : null}
      {desktop && openMenu ? (
        <Pressable
          onPress={openMenu}
          hitSlop={8}
          onHoverIn={() => setHoverMore(true)}
          onHoverOut={() => setHoverMore(false)}
          accessibilityRole="button"
          accessibilityLabel={t('Mehr zu diesem Eintrag')}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, !hover && !hoverMore && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="more" color={ink} size={size.icon} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Zweite Zeile: woher und wo, Ende, Art */
function subOf(row: DayRow): string {
  // Vorschlag (Blatt I): „Vorschlag · 15 Min. · frei bis 15:00“
  if (row.suggestion) return [t('Vorschlag'), t('{count} Min.', { count: row.suggestion.length }), t('frei bis {time}', { time: clockOf(row.suggestion.freeUntil) })].join(' · ');
  if (row.unplanned) return t('kein Vorschlag');
  const parts: string[] = [];
  if (row.cancelled) parts.push(t('Abgesagt'));
  if (row.group?.myAnswer === 'no') parts.push(t('Du kannst nicht'));
  if (row.overdue) parts.push(t('Überfällig'));
  // Me-Challenge statt „Habit“ (Blatt H: „21:30 Lesen · Me-Challenge · Tag 12 von 30“)
  const kind = row.habit?.challenge ? t('Me-Challenge') : t('Habit');
  if (row.sign === 'habit' || row.sign === 'habitDone') parts.push(row.sign === 'habitDone' ? `${kind} · ${t('geschafft')}` : kind);
  if (row.habit?.challenge) parts.push(t('Tag {day} von {of}', row.habit.challenge));
  // Was abends stehen bleibt oder wartet, sagt, warum: jeden Tag, noch so oft diese Woche, Frist (Blatt M)
  const settled = !row.inserted && !row.time && !row.past;
  if (settled && row.habit && row.sign === 'habit')
    parts.push(row.habit.left !== undefined ? t('diese Woche noch {n}-mal', { n: row.habit.left }) : row.habit.daily ? t('jeden Tag') : '');
  // Eingeschoben nennt die Art wie das Habit („Aufgabe · eingeschoben · bis 11:15“, Blatt I)
  if ((settled || row.deadline || (row.inserted && row.time)) && !row.habit && row.source === 'reminder' && !row.place) parts.push(row.deadline ? t('Aufgabe mit Frist') : t('Aufgabe'));
  if (row.group) parts.push(row.group.name);
  if (row.calendar) parts.push(row.calendar);
  if (row.allDay) parts.push(t('ganztägig'));
  // In der Liste nur der erste Teil der Adresse („Philippuskirche“, Blatt F), geöffnet steht sie ganz
  if (row.place) parts.push(row.place.split(',')[0]);
  else if (row.group?.byName) parts.push(t('von {name}', { name: row.group.byName }));
  // Eingeschoben vor dem Ende: „Habit · eingeschoben · bis 17:30“ (Blatt I)
  if (row.inserted) parts.push(t('eingeschoben'));
  if (row.endTime) parts.push(t('bis {time}', { time: row.endTime }));
  if (row.fits) parts.push(row.fits === 'early' ? t('passt auch früh') : t('passt auch spät'));
  return parts.filter(Boolean).join(' · ');
}

const SIGN = 10;

/** Linie zwischen den Zeilen: Tinte mit 10 % wie im Raster (Blatt G), in Looks ohne Hex-Farbe die Zeilenlinie */
export const LINE = () => (/^#[0-9a-f]{6}$/i.test(color.text.primary) ? withAlpha(color.text.primary, 0.1) : color.line.row);

/** Zeichen „Vorschlag“ aus der Legende von Blatt F und I: Fragezeichen im Kreis, wie im Raster */
function SuggestSign() {
  return (
    <View style={styles.suggest}>
      <Icon name="questionmark" size={8} color={color.text.secondary} />
    </View>
  );
}

/** Zeichen der festen Spalte, auch in Stapel und Habits */
export function Sign({ sign, quiet, important }: { sign: DaySign | 'aufgabeDone'; quiet: boolean; important?: boolean }) {
  const ink = quiet ? color.text.secondary : color.text.primary;
  // Sehr wichtige Frist: roter Punkt statt ○, wie im Raster (Blatt F)
  if (important && !quiet && sign === 'aufgabe') return <View style={[styles.dot, { backgroundColor: palette.red }]} />;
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
    way: { flexDirection: 'row', alignItems: 'baseline', paddingTop: space[12], marginBottom: -space[4] },
    // „Losfahren“ dünn und in der Farbe der Schrift (Maria Arkadieff, 2026-12-30), Zeichen in derselben Farbe
    wayLabel: { ...text.caption, fontFamily: font.light, flex: 1, marginLeft: space[12] },
    wayHook: { width: 12, height: 8, marginTop: 2, borderTopWidth: 1, borderRightWidth: 1, borderStyle: 'dashed', borderColor: color.text.primary },
    wayText: { color: color.text.primary },
    section: { paddingTop: space[24], paddingBottom: space[8], borderBottomWidth: 1, borderBottomColor: LINE() },
    sectionLabel: { ...text.body, color: color.text.primary },
    // Linien so kräftig wie im Raster und in Blatt F (Tinte mit 10 %)
    rowLine: { borderTopWidth: 1, borderTopColor: LINE() },
    dashedLine: { borderStyle: 'dashed', borderTopWidth: 1 },
    pressed: { opacity: 0.6 },
    // „Losfahren“ gehört zum Termin: Ist er geöffnet, liegt die Zeile mit in der hellen Fläche, ohne sich zu überlappen
    wayOpened: { marginBottom: 0 },
    rowAfterWay: { paddingTop: space[8] },
    // Hell hinterlegt wie im Entwurf (Papier mit 60 % auf dem Grund), etwas breiter als die Zeile
    opened: { backgroundColor: withAlpha(color.paper, 0.6), marginHorizontal: -space[8], paddingHorizontal: space[8] },
    timeCol: { width: 64, paddingTop: 2 },
    time: { ...text.meta, color: color.text.primary },
    timeFixed: { fontFamily: font.metaStrong },
    until: { color: color.text.secondary },
    signCol: { width: 18, height: text.bodyLarge.lineHeight, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    title: { ...text.bodyLarge },
    struck: { textDecorationLine: 'line-through' },
    sub: { ...text.small, color: color.text.secondary },
    trail: { marginLeft: space[12], alignSelf: 'center' },
    // Fläche wie die drei Punkte an den Karten (34), mittig zur ersten Zeile
    more: { width: 34, height: text.bodyLarge.lineHeight, marginLeft: space[8], alignItems: 'center', justifyContent: 'center' },
    moreHidden: { opacity: 0 },
    dot: { width: SIGN, height: SIGN, borderRadius: SIGN / 2 },
    square: { width: SIGN, height: SIGN, borderRadius: 2 },
    ring: { borderWidth: 1.5 },
    suggest: { width: SIGN + 4, height: SIGN + 4, borderRadius: (SIGN + 4) / 2, borderWidth: 1, borderColor: color.text.secondary, alignItems: 'center', justifyContent: 'center' },
    dashed: { borderStyle: 'dashed' },
    now: { flexDirection: 'row', alignItems: 'center', height: 16, marginVertical: -8, zIndex: 1 },
    // Die Jetzt-Linie liegt auf der Trennlinie darunter (marginVertical -8): Die Uhrzeit deckt sie mit dem Grund ab,
    // sonst lief die graue Linie durch „00:11“ (Prüfung 2026-12-30). Abstand als Polster, damit auch die Lücke deckt
    nowTime: { paddingRight: space[8], backgroundColor: color.bg.screen },
    nowLine: { flex: 1, height: 2, backgroundColor: color.text.primary },
  }),
);
