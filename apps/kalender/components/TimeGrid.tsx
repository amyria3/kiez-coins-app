import { useContext, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import type { DayRow } from '@kiezcoins/daten/data/dayRows';
import type { Grid, GridDay, GridItem } from '@kiezcoins/daten/data/gridDays';
import { capitalize, isoWeekday } from '@kiezcoins/daten/data/reminderDates';
import { travelOf, type Travel } from '@kiezcoins/daten/data/travel';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { t } from '@kiezcoins/sprache/texts';
import { Tap } from '@kiezcoins/ui/components/Tap';
import { useHoldMenu } from '@kiezcoins/ui/lib/holdMenu';
import { DragLock, LIFT_MS } from '@kiezcoins/ui/lib/liftDrag';
import { dragTap } from '@kiezcoins/ui/lib/tapGuard';
import { useMouse } from '@kiezcoins/ui/lib/mouse';
import { ManageButton, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { LINE, setOffText, travelText } from './DayList';
import { breaksWord } from '../lib/wordBreak';
import { color, font, palette, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/** Verschieben am Desktop rastet auf Viertelstunden ein */
const SNAP = 15;
/** Ab so vielen Pixeln ist es Ziehen, kein Antippen */
const DRAG_SLOP = 4;

/** Verschiebbar: eigene einmalige Einträge mit Uhrzeit und eingeplante Vorschläge, keine Habits, Fristen, Fremdes */
export const movable = (row: DayRow) =>
  row.source === 'reminder' && !row.past && !row.until && row.sign !== 'habit' && row.sign !== 'habitDone' && (!!row.time || !!row.inserted);

export type MoveTarget = { day: string; minute: number };

/** Minuten seit Mitternacht als „HH:MM“ */
const clockOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Höhe einer Stunde */
const HOUR = 48;
/** Unter dieser Breite (Punkte) stehen Uhrzeit und Titel eines Kastens in einem Text */
const NARROW_BOX = 160;
/** Rasterlinie: Tinte mit 10 %, wo die Tinte als Hex vorliegt; sonst die Zeilenlinie des Looks */
const GRID_LINE = LINE;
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
export function TimeGrid({
  grid,
  today,
  compact,
  wide,
  onOpen,
  onMove,
  todayOnly,
  todayFrom,
  menuOf,
  travel,
  dropAtRef,
  preview,
}: {
  grid: Grid;
  today: string;
  compact: boolean;
  wide: boolean;
  onOpen: (row: DayRow) => void;
  /** Am Desktop: Eintrag auf einen anderen Tag oder eine andere Uhrzeit gezogen */
  onMove?: (row: DayRow, to: MoveTarget) => void;
  /**
   * Heute greifbar wie in der Tagesliste, aber nur für heute eingeschoben (Habits, Vorschläge): bleibt beim Ziehen in
   * seiner Spalte, denn eingeschoben wird nur für heute (Koordinator 2026-12-30, Funktionen überall gleich)
   */
  todayOnly?: (row: DayRow) => boolean;
  /** Frühestens für `todayOnly` (Minute des Tages): jetzt, wie `Place.from` in der Tagesliste */
  todayFrom?: number;
  /** Menü am Kasten wie an der Zeile im Tag: Halten, mit Maus dazu ••• beim Darüberfahren */
  menuOf?: (row: DayRow) => ActionItem[];
  /** Fahrzeiten je Eintrag: gestrichelter Pfeil „18 Min.“ über dem Termin (Blatt F) */
  travel?: ReadonlyMap<string, Travel>;
  /**
   * Für Aufgaben, die aus dem Stapel daneben hereingezogen werden (Desktop): Das Raster legt hier ab, welcher Tag und
   * welche Uhrzeit unter einem Punkt im Fenster liegen, `null` außerhalb der Spalten.
   */
  /** Eine hereingezogene Aufgabe, solange sie über dem Raster schwebt: rastet in der Spalte des Zieltags ein */
  preview?: { day: string; minute: number; length: number; title: string } | null;
  dropAtRef?: MutableRefObject<((x: number, y: number) => MoveTarget | null) | null>;
}) {
  // Stundenzahlen wachsen mit der Systemschrift: Bei sehr großer Schrift brachen „10“, „11“, „12“ in 28 sonst in zwei
  // Zeilen und lagen übereinander (iPhone-Simulator, 2026-12-30)
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(Math.max(1, fontScale), MAX_FONT_SCALE);
  const gutter = Math.ceil(GUTTER * scale);
  // Kopf der Tage: eine gemeinsame Schriftgröße für alle Spalten, so groß, wie die schmalste Spalte „30.“ und „Mo“
  // fasst. Vorher setzte jede Spalte ihre Größe selbst, die Spalten waren verschieden groß (Simulator am Mac,
  // 2026-12-30, xxxl).
  const [cells, setCells] = useState<Record<string, number>>({});
  const cell = Math.min(...grid.days.filter((d) => !d.empty).map((d) => cells[d.day] ?? Infinity));
  const [probe, setProbe] = useState({ date: 0, weekday: 0 });
  const headScale =
    fontScale > 1 && cell > 0 && cell < Infinity && probe.date > 0 && probe.weekday > 0
      ? Math.max(
          1,
          // Am Handy in 3 Tagen und am Desktop stehen „Mi“ und „30.“ nebeneinander, in der Woche am Handy untereinander
          compact
            ? Math.min(fontScale, (cell - HEAD_PAD) / probe.date, (cell - HEAD_PAD) / probe.weekday)
            : Math.min(fontScale, (cell - HEAD_PAD - space[4]) / (probe.date + probe.weekday)),
        )
      : undefined;
  // Lage der Tagesspalten, damit Ziehen nach links und rechts den Tag wechselt
  const columns = useRef<Record<string, { x: number; width: number }>>({});
  const dayAt = (fromDay: string, dx: number) => {
    const from = columns.current[fromDay];
    if (!from) return fromDay;
    const x = from.x + from.width / 2 + dx;
    return (
      grid.days.find((d) => {
        const c = columns.current[d.day];
        return c && x >= c.x && x < c.x + c.width;
      })?.day ?? fromDay
    );
  };
  // Spalten im Fenster (nur Web): Wo eine hereingezogene Aufgabe landet, auf 15 Minuten gerundet
  const columnEls = useRef<Record<string, unknown>>({});
  useEffect(() => {
    if (!dropAtRef) return;
    dropAtRef.current = (x, y) => {
      for (const d of grid.days) {
        const el = columnEls.current[d.day] as { getBoundingClientRect?: () => DOMRect } | undefined;
        const box = el?.getBoundingClientRect?.();
        if (!box || x < box.left || x >= box.right || y < box.top || y >= box.bottom) continue;
        const minute = grid.firstHour * 60 + Math.round((((y - box.top) / HOUR) * 60) / SNAP) * SNAP;
        return { day: d.day, minute: Math.min(Math.max(minute, grid.firstHour * 60), grid.lastHour * 60 - SNAP) };
      }
      return null;
    };
    return () => {
      dropAtRef.current = null;
    };
  }, [dropAtRef, grid]);
  // Die Spalte mit dem gezogenen Eintrag liegt oben, sonst verschwände er hinter den Spalten rechts daneben
  const [lifted, setLifted] = useState<string | null>(null);
  // Ziehen auf jeder Breite und in der App (Bedienung nach Zeigegerät, Maria Arkadieff, 2026-12-30; Koordinator: „In der
  // iPhone-App lässt sich im Raster kein Kasten verschieben“). Mit der Maus zieht der Kasten sofort. Mit dem Finger
  // rollt ein Zug das Raster; erst Halten hebt den Kasten an wie die Zeile im Tag (`byHold`).
  const mouse = useMouse();
  const drag = onMove ? { dayAt, onMove, lift: setLifted, byHold: !(Platform.OS === 'web' && (wide || mouse)) } : undefined;
  const hours = Array.from({ length: grid.lastHour - grid.firstHour + 1 }, (_, i) => grid.firstHour + i);
  const height = (grid.lastHour - grid.firstHour) * HOUR;
  const top = (minute: number) => ((minute - grid.firstHour * 60) / 60) * HOUR;
  const hasAllDay = grid.days.some((d) => d.allDay.length || d.more);
  return (
    <View>
      <View style={styles.headRow}>
        <View style={{ width: gutter }} />
        {grid.days.map((d) => (
          <View
            key={d.day}
            style={[styles.headCell, widthOf(d, wide)]}
            onLayout={d.empty ? undefined : (e: LayoutChangeEvent) => {
              const w = Math.floor(e.nativeEvent.layout.width);
              setCells((c) => (c[d.day] === w ? c : { ...c, [d.day]: w }));
            }}
          >
            <DayHead day={d.day} today={d.day === today} compact={compact} empty={d.empty} scale={headScale} />
          </View>
        ))}
        {fontScale > 1 ? (
          <View pointerEvents="none" style={styles.probe} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text noTranslate maxFontSizeMultiplier={1} style={styles.date} onLayout={(e) => setProbe((p) => ({ ...p, date: e.nativeEvent.layout.width }))}>
              30.
            </Text>
            <Text noTranslate maxFontSizeMultiplier={1} style={styles.weekday} onLayout={(e) => setProbe((p) => ({ ...p, weekday: e.nativeEvent.layout.width }))}>
              Mo
            </Text>
          </View>
        ) : null}
      </View>
      {hasAllDay ? (
        <View style={styles.headRow}>
          <View style={{ width: gutter }} />
          {grid.days.map((d) => (
            <View key={d.day} style={[styles.allDayCell, widthOf(d, wide)]}>
              {d.allDay.map((row) => (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} key={row.key} noTranslate numberOfLines={1} style={[styles.allDay, row.past && styles.quiet]}>
                  {capitalize(row.title)}
                </Text>
              ))}
              {d.more ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate numberOfLines={1} style={styles.more}>
                  {t('+{count} ohne Uhrzeit', { count: String(d.more) })}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={[styles.body, { height: height + space[8] }]}>
        <View style={{ width: gutter }}>
          {hours.map((h) => (
            <Text key={h} noTranslate numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hour, { top: top(h * 60) - Math.round(7 * scale) }]}>
              {h}
            </Text>
          ))}
        </View>
        {/* Stundenlinien über alle Tage */}
        <View pointerEvents="none" style={[styles.lines, { left: gutter }]}>
          {hours.map((h) => (
            <View key={h} style={[styles.hourLine, { top: top(h * 60) }]} />
          ))}
        </View>
        {grid.days.map((d, n) => (
          <View
            key={d.day}
            ref={(el: unknown) => {
              columnEls.current[d.day] = el;
            }}
            style={[styles.column, widthOf(d, wide), n > 0 && styles.columnLine, lifted === d.day && styles.lifted]}
            onLayout={(e: LayoutChangeEvent) => {
              columns.current[d.day] = {
                x: e.nativeEvent.layout.x,
                width: e.nativeEvent.layout.width,
              };
            }}
          >
            {preview && preview.day === d.day ? (
              <View pointerEvents="none" style={[styles.place, styles.previewPlace, { top: top(preview.minute) + 1, minHeight: Math.max((preview.length / 60) * HOUR - 2, 20) }]}>
                {/* Wächst nach unten, bis der ganze Titel zu lesen ist: Beim Ziehen zählt, was man ablegt */}
                <View style={[styles.box, styles.boxNarrow, styles.dashed, styles.preview]}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate style={[styles.titleShort, HYPHENATE]}>
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate style={styles.meta}>{`${clockOf(preview.minute)}\n`}</Text>
                    {capitalize(preview.title)}
                  </Text>
                </View>
              </View>
            ) : null}
            {/* Andere haben keine Zeit (Blatt F): blasse Fläche hinter den Einträgen, Name oben in der Fläche */}
            {d.busy.map((b) => (
              <View
                key={`${b.name}:${b.start}`}
                pointerEvents="none"
                style={[
                  styles.busy,
                  {
                    top: top(b.start) + 1,
                    height: Math.max(((b.end - b.start) / 60) * HOUR - 2, 20),
                  },
                ]}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate numberOfLines={1} style={styles.busyLabel}>
                  {compact ? b.name : b.title ? t('{name}: {title}', { name: b.name, title: b.title }) : t('{name} hat keine Zeit', { name: b.name })}
                </Text>
              </View>
            ))}
            {d.items.map((item) => (
              <Box
                key={item.row.key}
                item={item}
                day={d.day}
                top={top(item.start)}
                height={((item.end - item.start) / 60) * HOUR}
                compact={compact}
                wide={wide}
                onOpen={onOpen}
                drag={
                  !drag
                    ? undefined
                    : d.day === today && todayOnly?.(item.row)
                      ? { ...drag, oneDay: true, from: todayFrom }
                      : movable(item.row)
                        ? drag
                        : undefined
                }
                menu={menuOf?.(item.row) ?? []}
                mouse={mouse}
              />
            ))}
            {compact || !travel
              ? null
              : d.items.map((item) => {
                  const way = travelOf(item.row, travel);
                  // Schrift nie auf Schrift: Endet direkt davor ein anderer Kasten, fehlt der Haken hier. Die Fahrzeit
                  // steht dann im Tag („Losfahren“) und im geöffneten Termin.
                  const room = (WAY_HEIGHT / HOUR) * 60;
                  if (d.items.some((o) => o !== item && o.start < item.start && o.end > item.start - room)) return null;
                  return way ? <Way key={`way:${item.row.key}`} top={top(item.start)} travel={way} /> : null;
                })}
            {d.deadlines.map(({ row, at, lane, lanes }) => (
              <Deadline key={row.key} row={row} top={top(at)} lane={lane} lanes={lanes} compact={compact} wide={wide} />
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

/** Gestrichelter Haken mit der Fahrzeit direkt über dem Kasten (Blatt F: „⤷ 18 Min.“) */
function Way({ top, travel }: { top: number; travel: Travel }) {
  return (
    <View pointerEvents="none" style={[styles.way, { top: top - WAY_HEIGHT }]} accessibilityLabel={`${setOffText(travel)} · ${travelText(travel)}`}>
      <View style={styles.wayHook} />
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate numberOfLines={1} style={styles.wayLabel}>
        {travel.estimated ? t('ca. {count} Min.', { count: travel.minutes }) : t('{count} Min.', { count: travel.minutes })}
      </Text>
    </View>
  );
}
const WAY_HEIGHT = 16;

/**
 * Woche am Handy: Spalten um 40 Punkte breit. Titel trennen dort nach Silben wie im Entwurf („Blut-abnahme“,
 * „Kunden-gespräch“, Blatt F), schon ab 6 Zeichen. Sonst brach der Browser Namen ohne Strich mitten im Wort
 * („Jogg|en“), weil eingetragene Titel als Namen gelten und nie getrennt werden (T.tsx).
 */
const HYPHENATE = Platform.OS === 'web' ? ({ hyphens: 'auto', hyphenateLimitChars: '6 3 3', WebkitHyphenateLimitBefore: 3, WebkitHyphenateLimitAfter: 3 } as object) : null;

/** Lage eines Kastens in seiner Spalte */
const placeOf = (item: GridItem, top: number, height: number) => ({
  top: top + 1,
  height: Math.max(height - 2, 20),
  left: `${(100 / item.lanes) * item.lane}%` as const,
  width: `${100 / item.lanes}%` as const,
});

const widthOf = (d: GridDay, wide: boolean) => (d.empty ? { width: wide ? EMPTY_DAY_WIDE : EMPTY_DAY } : { flex: 1, minWidth: 0 });

/** „Mo 28.“; leerer Tag nur die Zahl, Woche am Handy untereinander */
/** Luft neben „30.“ in der Spalte: Polster des Kopfs und der gelben Markierung */
const HEAD_PAD = 4 * space[4];

function DayHead({ day, today, compact, empty, scale }: { day: string; today: boolean; compact: boolean; empty: boolean; scale?: number }) {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = weekdayShort(isoWeekday(new Date(y, m - 1, d)));
  return (
    <View style={[styles.head, compact && styles.headCompact]}>
      {empty && !compact ? null : (
        <Text noTranslate numberOfLines={1} maxFontSizeMultiplier={scale} style={styles.weekday}>
          {weekday}
        </Text>
      )}
      <View style={today ? styles.todayMark : undefined}>
        <Text noTranslate numberOfLines={1} maxFontSizeMultiplier={scale} style={[styles.date, empty && styles.dateEmpty, today && styles.dateToday]}>{`${d}.`}</Text>
      </View>
    </View>
  );
}

function Box({
  item,
  day,
  top,
  height,
  compact,
  wide,
  onOpen,
  drag,
  menu = [],
  mouse = false,
}: {
  item: GridItem;
  day: string;
  top: number;
  height: number;
  compact: boolean;
  /** Desktop: Nur hier rückt die Uhrzeit in schmalen Spalten aus dem Kasten; am Handy steht sie wie in Blatt F oben */
  wide?: boolean;
  onOpen: (row: DayRow) => void;
  drag?: {
    dayAt: (fromDay: string, dx: number) => string;
    onMove: (row: DayRow, to: MoveTarget) => void;
    lift: (day: string | null) => void;
    byHold?: boolean;
    oneDay?: boolean;
    from?: number;
  };
  menu?: ActionItem[];
  /** Maus da: Darüberfahren zeigt ••• */
  mouse?: boolean;
}) {
  // Gezogen liegt der Kasten über den anderen: Im Rahmen des Menüs gilt die Ebene des Rahmens, nicht die des Kastens
  const [up, setUp] = useState(false);
  const own = { item, day, top, height, compact, wide, onOpen, drag, mouse, onUp: setUp };
  if (!menu.length) return <BoxBody {...own} />;
  // Das Menü misst seinen Rahmen, um sich daneben zu öffnen: Der Rahmen liegt darum genau auf dem Kasten
  return (
    <ManageButton
      items={menu}
      label="Mehr zu diesem Eintrag"
      style={[styles.place, placeOf(item, top, height), up && styles.upFrame]}
      trigger={(open) => <BoxBody {...own} openMenu={open} framed />}
    />
  );
}

function BoxBody({
  item,
  day,
  top,
  height,
  compact,
  wide,
  onOpen,
  drag,
  mouse,
  openMenu,
  framed,
  onUp,
}: {
  item: GridItem;
  day: string;
  top: number;
  height: number;
  compact: boolean;
  wide?: boolean;
  onOpen: (row: DayRow) => void;
  drag?: {
    dayAt: (fromDay: string, dx: number) => string;
    onMove: (row: DayRow, to: MoveTarget) => void;
    lift: (day: string | null) => void;
    byHold?: boolean;
    /** Bleibt in seiner Spalte (`todayOnly`) */
    oneDay?: boolean;
    /** Frühestens (Minute des Tages): heute Eingeschobenes nicht in die Vergangenheit, wie in der Tagesliste */
    from?: number;
  };
  mouse?: boolean;
  openMenu?: () => void;
  /** Liegt im Rahmen des Menüs, der schon die Lage trägt */
  framed?: boolean;
  /** Gezogen oder angehoben: Der Rahmen kommt nach vorn */
  onUp?: (up: boolean) => void;
}) {
  const { row } = item;
  const [hover, setHover] = useState(false);
  // Schmale Spalte (Woche neben dem Stapel): Uhrzeit und Titel laufen als ein Text über alle Zeilen des Kastens, statt
  // dass die Uhrzeit eine eigene Zeile belegt und der Titel nach einer Zeile abbricht (Blatt F, Woche)
  const [narrow, setNarrow] = useState(false);
  const [shift, setShift] = useState<{ dx: number; dy: number; minutes: number } | null>(null);
  useEffect(() => {
    onUp?.(!!shift);
  }, [!!shift]); // eslint-disable-line react-hooks/exhaustive-deps
  const snapped = (dy: number) => Math.max(Math.round(((dy / HOUR) * 60) / SNAP) * SNAP, (drag?.from ?? 0) - item.start);
  // Nach dem Ablegen öffnet der Eintrag nicht (das Klicken des Browsers beim Loslassen zählt nicht)
  const tapAfterDrag = useRef(dragTap()).current;
  const byHold = !!drag?.byHold;
  // Mit dem Finger: Halten hebt an, Loslassen ohne Ziehen öffnet das Menü (wie `track` in der Tagesliste)
  const hold = useHoldMenu(byHold ? undefined : openMenu);
  const lock = useContext(DragLock);
  const held = useRef({ lifted: false, dragging: false, timer: null as ReturnType<typeof setTimeout> | null });
  const [lifted, setLiftedBox] = useState(false);
  const raise = () => {
    held.current.lifted = true;
    setLiftedBox(true);
    lock(true);
    tapAfterDrag.drag();
    drag?.lift(day);
    setShift({ dx: 0, dy: 0, minutes: 0 });
  };
  const settle = () => {
    if (held.current.timer) clearTimeout(held.current.timer);
    held.current = { lifted: false, dragging: false, timer: null };
    setLiftedBox(false);
    lock(false);
    setShift(null);
    drag?.lift(null);
  };
  // Nie mit gesperrter Seite zurückbleiben, auch wenn der Kasten verschwindet
  useEffect(
    () => () => {
      if (held.current.timer) clearTimeout(held.current.timer);
      if (held.current.lifted) lock(false);
    },
    [lock],
  );
  // Im Browser zählt fürs Rollen nur, was beim Aufsetzen galt: Angehoben hält ein eigener Zuhörer die Seite still
  useEffect(() => {
    if (!lifted || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('touchmove', stop, { passive: false });
    return () => document.removeEventListener('touchmove', stop);
  }, [lifted]);
  const holdIn = () => {
    if (!byHold) return;
    if (held.current.timer) clearTimeout(held.current.timer);
    held.current.timer = setTimeout(raise, LIFT_MS);
  };
  const holdOut = () => {
    if (!byHold) return;
    if (held.current.timer) clearTimeout(held.current.timer);
    held.current.timer = null;
    if (!held.current.lifted) return;
    // Erst nach dem Ereignis prüfen: Beim Ziehen endet das Tippen, bevor das Ziehen beginnt
    setTimeout(() => {
      if (!held.current.lifted || held.current.dragging) return;
      settle();
      openMenu?.();
    }, 0);
  };
  const pan = useMemo(
    () =>
      drag
        ? PanResponder.create({
            onMoveShouldSetPanResponderCapture: (_e, g) => (drag.byHold ? held.current.lifted : Math.hypot(g.dx, g.dy) > DRAG_SLOP),
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: () => {
              tapAfterDrag.drag();
              held.current.dragging = true;
              drag.lift(day);
            },
            onPanResponderMove: (_e, g) => setShift({ dx: drag.oneDay ? 0 : g.dx, dy: (snapped(g.dy) / 60) * HOUR, minutes: snapped(g.dy) }),
            onPanResponderRelease: (_e, g) => {
              if (drag.byHold) settle();
              setShift(null);
              drag.lift(null);
              const minute = Math.max(0, Math.min(24 * 60 - SNAP, item.start + snapped(g.dy)));
              const to = { day: drag.oneDay ? day : drag.dayAt(day, g.dx), minute };
              if (to.day !== day || minute !== item.start) drag.onMove(row, to);
            },
            onPanResponderTerminate: () => {
              if (drag.byHold) settle();
              setShift(null);
              drag.lift(null);
            },
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drag, day, item.start, row.key],
  );
  const opens = row.source === 'reminder' || row.source === 'group' || row.source === 'event';
  const quiet = row.past;
  const dashed = row.sign === 'linked' || row.inserted;
  const hhmm = `${String(Math.floor(item.start / 60)).padStart(2, '0')}:${String(item.start % 60).padStart(2, '0')}`;
  // Beim Ziehen zeigt der Eintrag die neue Uhrzeit
  const shown = shift ? clockOf(Math.max(0, item.start + shift.minutes)) : null;
  const meta = [shown ?? (row.inserted ? hhmm : row.time), row.group?.name ?? (row.source === 'saved' ? row.calendar : undefined)].filter(Boolean).join(' · ');
  // Am Handy in 3 Tagen kleinere Schrift wie in Blatt F, damit „Oma zum Arzt“ in die Spalte passt
  const phone = !wide && !compact;
  // Größere Systemschrift (Simulator 2026-12-30): Passen Uhrzeit und Titel untereinander, stehen sie so, bei Bedarf ohne
  // Innenrand oben und unten. Passt nur eine Zeile, bekommt sie der Titel; die Uhrzeit zeigt die Lage im Raster, und
  // VoiceOver liest sie im Label. Bei normaler Schrift bleibt alles wie in Blatt F.
  const { fontScale } = useWindowDimensions();
  const fs = Math.min(Math.max(1, fontScale), MAX_FONT_SCALE);
  const scaled = fs > 1;
  const metaLine = phone ? 15 : 17;
  const titleLine = phone ? 16 : 21;
  // Innen: Höhe ohne Abstand zum Nachbarn (2) und ohne Rahmen (2 × 1,5)
  const inner = height - 5;
  const twoFit = inner >= (metaLine + titleLine) * fs;
  const short = scaled ? !twoFit : height < 44;
  const tight = scaled && twoFit && inner < (metaLine + titleLine) * fs + 2 * space[4];
  const lines = compact
    ? Math.max(1, Math.floor((height - 8) / (15 * fs)))
    : scaled
    ? Math.max(1, Math.floor((inner - (tight ? 0 : 2 * space[4]) - metaLine * fs) / (titleLine * fs)))
    : Math.max(1, Math.floor((height - 8) / (phone ? 15 : 19)) - 1);
  const narrowLines = Math.max(1, Math.floor((height - 8) / (17 * fs)));
  // Eine Zeile, die nicht in den Kasten passt, wächst nur so weit, wie der Kasten hoch ist (Simulator 2026-12-30: in der
  // Woche sah man vom „P“ nur die obere Hälfte). Aus der Höhe innen und der Zeilenhöhe bei normaler Schrift.
  const oneLine = compact ? 15 : phone ? 15 : 17;
  const oneInner = height - 5 - (compact ? 4 : 0);
  const oneScale = Math.max(1, Math.min(MAX_FONT_SCALE, oneInner / oneLine));
  const titleScale = compact && lines === 1 ? oneScale : short ? oneScale : MAX_FONT_SCALE;
  return (
    // Außen Lage und Ziehen, innen Antippen: Pressable übernimmt sonst die Berührung, und Ziehen käme nie an
    <View
      {...(pan?.panHandlers ?? {})}
      onLayout={compact || !wide ? undefined : (e: LayoutChangeEvent) => setNarrow(e.nativeEvent.layout.width < NARROW_BOX)}
      // Gekürzter Titel: Im Browser steht er beim Darüberfahren ganz da, geöffnet ohnehin
      ref={(el: unknown) => {
        if (Platform.OS === 'web' && el) (el as { title: string }).title = [row.time, capitalize(row.title)].filter(Boolean).join(' ');
      }}
      style={[
        framed ? [StyleSheet.absoluteFill, styles.framed] : [styles.place, placeOf(item, top, height)],
        shift && [styles.dragging, { transform: [{ translateX: shift.dx }, { translateY: shift.dy }] }],
        // Angehoben mit dem Finger: Schatten wie der Kasten, der aus dem Stapel hereingezogen wird
        lifted && styles.preview,
      ]}
    >
      <Tap
        onHoverIn={drag || mouse ? () => setHover(true) : undefined}
        onHoverOut={drag || mouse ? () => setHover(false) : undefined}
        onPressIn={
          drag
            ? () => {
                tapAfterDrag.down();
                holdIn();
              }
            : undefined
        }
        onPressOut={(e) => {
          holdOut();
          hold.onPressOut?.(e);
        }}
        // Ohne Formular (verbundener Kalender) öffnet Tippen das Menü, wie an der Zeile im Tag
        onPress={opens ? () => tapAfterDrag.tap() && onOpen(row) : openMenu}
        // Halten öffnet das Menü wie an der Zeile im Tag (`useHoldMenu`)
        onLongPress={shift ? undefined : hold.onLongPress}
        delayLongPress={400}
        disabled={!opens && !openMenu}
        accessibilityRole={opens ? 'button' : undefined}
        accessibilityLabel={[row.time, row.title, row.cancelled ? t('Abgesagt') : null].filter(Boolean).join(', ')}
        accessibilityActions={openMenu ? [{ name: 'menu', label: t('Mehr zu diesem Eintrag') }] : undefined}
        onAccessibilityAction={openMenu ? () => openMenu() : undefined}
        style={({ pressed }) => [
          styles.box,
          compact && styles.boxCompact,
          (short || tight) && !compact && styles.boxShort,
          (narrow || phone) && styles.boxNarrow,
          dashed && styles.dashed,
          row.inserted && styles.inserted,
          row.source === 'saved' && styles.saved,
          quiet && styles.boxQuiet,
          pressed && !shift && styles.pressed,
          drag && !byHold && styles.grab,
          shift && styles.grabbing,
        ]}
      >
        {/* Drei Linien beim Darüberfahren: Das lässt sich verschieben (Blatt F, Maria 2026-12-28) */}
        {drag && !byHold && (hover || shift) && !row.inserted ? (
          <View pointerEvents="none" style={styles.grip}>
            <Icon name="burger" size={14} color={color.text.secondary} />
          </View>
        ) : null}
        {compact ? (
          <CardTitle text={row.title} lines={lines} maxScale={titleScale} style={[styles.titleCompact, HYPHENATE, quiet && styles.quiet, row.cancelled && styles.struck]}>
            {capitalize(row.title)}
          </CardTitle>
        ) : narrow && !short ? (
          // Vorschlag in der schmalen Spalte: Fragezeichen hinter dem Titel statt im Kreis daneben (Blatt F, Woche)
          <CardTitle text={row.title} lines={narrowLines} style={[styles.titleShort, HYPHENATE, quiet && styles.quiet]}>
            {/* Nur zwei Zeilen Platz: Der Titel bekommt beide, die Uhrzeit steht links am Raster */}
            {/* Zeit in eigener Zeile, der Titel darunter (Blatt F, Woche): sonst trennt er sich in die Zeile der Zeit hinein */}
            {narrowLines >= 3 ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate style={[styles.meta, quiet && styles.quiet]}>{`${meta}\n`}</Text> : null}
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate style={[HYPHENATE, row.cancelled && styles.struck]}>
              {capitalize(row.title)}
            </Text>
            {row.inserted ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.suggestInline}>?</Text> : null}
          </CardTitle>
        ) : short ? (
          // Zu niedrig für zwei Zeilen: Zeit und Titel in einer
          <Text maxFontSizeMultiplier={titleScale} noTranslate numberOfLines={1} style={[phone ? styles.titleCompact : styles.titleShort, quiet && styles.quiet]}>
            {/* Halb breit am Handy: der Titel statt der Uhrzeit, wie bei den höheren Kästen daneben (Simulator 2026-12-30) */}
            {narrow || scaled || (phone && item.lanes > 1) ? null : <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate style={[styles.meta, phone && styles.metaPhone, quiet && styles.quiet]}>{`${meta}  `}</Text>}
            <Text maxFontSizeMultiplier={titleScale} noTranslate style={row.cancelled && styles.struck}>
              {capitalize(row.title)}
            </Text>
          </Text>
        ) : (
          <>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate numberOfLines={1} style={[styles.meta, styles.metaKeep, phone && styles.metaPhone, quiet && styles.quiet, row.inserted && styles.metaSuggested]}>
              {meta}
            </Text>
            {row.inserted ? (
              // Zeichen „Vorschlag“ aus der Legende von Blatt F: Fragezeichen im Kreis
              <View style={styles.suggestMark}>
                <Icon name="questionmark" size={10} color={color.text.secondary} />
              </View>
            ) : null}
            <CardTitle text={row.title} lines={lines} style={[phone ? styles.titleCompact : styles.title, HYPHENATE, quiet && styles.quiet, row.cancelled && styles.struck]}>
              {capitalize(row.title)}
            </CardTitle>
          </>
        )}
      </Tap>
      {/* ••• mit Maus beim Darüberfahren und mit Tastatur-Fokus, unten rechts im Kasten: Oben rechts stehen schon die
          drei Linien zum Ziehen (Blatt F). In niedrigen Kästen und in der Woche am Handy fehlt der Platz, dort öffnen
          Halten und die Tastatur (Aktion „Mehr zu diesem Eintrag“) das Menü. */}
      {openMenu && mouse && !short && !compact && !shift ? (
        <Pressable
          onPress={openMenu}
          onHoverIn={() => setHover(true)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={t('Mehr zu diesem Eintrag')}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.boxMore, !hover && !focused && styles.boxMoreHidden, pressed && styles.pressed]}
        >
          <Icon name="more" size={14} color={color.text.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Titel einer Karte im Raster. Im Browser trennt die Silbentrennung mit Strich. Am iPhone gibt es keine; bricht ein
 * Wort dort mitten durch, steht der Titel in einer Zeile und endet mit „…“ (`breaksWord`), wie lange Namen in Leisten
 * gekürzt und nicht umbrochen werden (UX_UI_Regeln).
 */
function CardTitle({ text: title, lines, maxScale = MAX_FONT_SCALE, style, children }: { text: string; lines?: number; maxScale?: number; style: TextStyleProp; children: React.ReactNode }) {
  // Gekürzt gilt für diesen Titel; ein anderer Titel wird neu gemessen
  const [cut, setCut] = useState<string | null>(null);
  const isCut = cut === title;
  return (
    <Text
      maxFontSizeMultiplier={maxScale}
      noTranslate
      numberOfLines={isCut ? 1 : lines}
      style={style}
      onTextLayout={Platform.OS === 'web' || isCut ? undefined : (e) => (breaksWord(e.nativeEvent.lines.map((l) => l.text)) ? setCut(title) : undefined)}
    >
      {children}
    </Text>
  );
}
type TextStyleProp = React.ComponentProps<typeof Text>['style'];

/** Frist: Linie zur Uhrzeit, darunter „bis 18:00 Steuer abgeben“; das Zeichen ○ wie in der Liste */
function Deadline({ row, top, lane, lanes, compact, wide }: { row: DayRow; top: number; lane: number; lanes: number; compact: boolean; wide: boolean }) {
  const phone = !wide && !compact;
  // Größere Systemschrift: In der Spur reicht der Platz nicht für Uhrzeit und Titel, dann steht nur der Titel da wie im
  // Kasten; die Linie zeigt die Uhrzeit (Simulator 2026-12-30: „18… / S…“)
  const { fontScale } = useWindowDimensions();
  const scaled = fontScale > 1;
  // Schmal wie die Kästen am Desktop in der Woche: nur der Titel, die Linie zeigt die Uhrzeit
  const [narrow, setNarrow] = useState(false);
  const ink = row.past ? color.text.secondary : color.text.primary;
  // Trifft die Frist auf einen Kasten, steht sie in ihrer eigenen Spur daneben, wie zwei Termine (Daria, 2026-12-29:
  // „flex nutzen damit beides Platz hat“). Allein geht die Linie über die ganze Spalte.
  const place = lanes > 1 ? { left: `${(100 / lanes) * lane}%` as const, width: `${100 / lanes}%` as const, right: undefined, paddingHorizontal: 2 } : null;
  return (
    <View
      pointerEvents="none"
      style={[styles.deadline, { top: top - 1 }, place]}
      onLayout={place && wide && !compact ? (e: LayoutChangeEvent) => setNarrow(e.nativeEvent.layout.width < NARROW_BOX) : undefined}
    >
      <View style={[styles.deadlineLine, { backgroundColor: place && row.important && !row.past ? palette.red : ink }]} />
      {place ? (
        // In der Spur aufgebaut wie der Kasten daneben, nach Silben getrennt. Die Linie zeigt schon die Frist, das ○
        // entfällt; sehr wichtig färbt die Linie rot.
        <View style={[styles.deadlineStack, (phone || narrow) && styles.deadlineStackPhone, compact && styles.deadlineStackCompact]}>
          {/* Woche am Handy wie die Kästen dort nur der Titel; sonst Uhrzeit oben, darunter der Titel */}
          {compact || narrow || scaled ? null : (
            // Am Handy ist die Spur zu schmal für „bis 18:00“: dort nur die Uhrzeit wie im Kasten daneben
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate numberOfLines={1} style={[styles.meta, phone && styles.metaPhone, { color: ink }]}>
              {phone ? row.time : t('bis {time}', { time: row.time ?? '' })}
            </Text>
          )}
          <CardTitle text={row.title} lines={2} style={[compact || phone ? styles.titleCompact : styles.titleShort, HYPHENATE, { color: ink }]}>
            {capitalize(row.title)}
          </CardTitle>
        </View>
      ) : (
        <View style={styles.deadlineLabel}>
          {/* Sehr wichtige Frist: roter Punkt statt ○ (Blatt F, Maria 2026-12-28: „einfach roten Punkt“) */}
          <View style={row.important && !row.past ? styles.importantDot : [styles.ring, { borderColor: ink }]} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} noTranslate numberOfLines={1} style={[styles.small, styles.deadlineText, { color: ink }]}>
            {compact ? t('bis {time}', { time: row.time ?? '' }) : `${t('bis {time}', { time: row.time ?? '' })} ${capitalize(row.title)}`}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    way: { position: 'absolute', left: 6, right: 2, height: WAY_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: space[4], zIndex: 1 },
    wayHook: { width: 18, height: 10, marginBottom: 1, borderTopWidth: 1, borderRightWidth: 1, borderStyle: 'dashed', borderColor: color.text.secondary },
    wayLabel: { ...text.meta, fontSize: 11, lineHeight: 13, color: color.text.secondary },
    headRow: { flexDirection: 'row' },
    probe: { position: 'absolute', opacity: 0, flexDirection: 'row' },
    headCell: { paddingBottom: space[8] },
    head: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: space[4],
      paddingHorizontal: space[4],
    },
    headCompact: {
      flexDirection: 'column',
      alignItems: 'center',
      gap: 0,
      paddingHorizontal: 0,
    },
    weekday: { ...text.small, color: color.text.secondary },
    date: { ...text.bodyStrong, color: color.text.primary },
    dateEmpty: { ...text.small, color: color.text.secondary },
    // Heute wie mit Textmarker (Entwürfe A–F: Gelb nur für „heute“), Farbe der Markierung in jedem Look lesbar
    todayMark: {
      backgroundColor: color.selection.fill,
      borderRadius: 4,
      paddingHorizontal: space[4],
    },
    dateToday: { color: color.selection.text },
    allDayCell: { paddingHorizontal: 2, paddingBottom: space[4], gap: 2 },
    allDay: {
      ...text.caption,
      color: color.text.primary,
      backgroundColor: color.bg.surface,
      borderRadius: 4,
      paddingHorizontal: space[4],
      overflow: 'hidden',
    },
    body: { flexDirection: 'row' },
    hour: {
      ...text.meta,
      color: color.text.secondary,
      position: 'absolute',
      left: 0,
    },
    lines: { position: 'absolute', top: 0, right: 0, bottom: 0 },
    hourLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 1,
      // Rasterlinien klar sichtbar wie in Blatt F: Tinte mit 10 % auf dem Grund (im Entwurf #D7D5CD auf #EDEBE2)
      backgroundColor: GRID_LINE(),
    },
    column: { position: 'relative' },
    columnLine: {
      borderLeftWidth: 1,
      borderLeftColor: GRID_LINE(),
    },
    lifted: { zIndex: 5 },
    place: { position: 'absolute', paddingHorizontal: 2 },
    framed: { paddingHorizontal: 2 },
    previewPlace: { left: 0, right: 0, zIndex: 6 },
    preview: { boxShadow: '0 6px 16px rgba(0,0,0,0.12)' } as object,
    box: {
      flex: 1,
      paddingHorizontal: space[8],
      paddingVertical: space[4],
      borderWidth: 1.5,
      borderColor: color.text.primary,
      borderRadius: 6,
      backgroundColor: color.bg.surface,
      overflow: 'hidden',
    },
    // Halbe Stunde ist 24 hoch: ohne Innenrand oben und unten und mit der Zeilenhöhe von `small` (17) passt eine Zeile
    // samt Unterlängen hinein. Vorher schnitt der Rahmen g, j und p ab (Maria, 2026-12-29).
    boxShort: { paddingVertical: 0, justifyContent: 'center' },
    boxNarrow: { paddingHorizontal: 6 },
    boxCompact: { paddingHorizontal: 3, paddingVertical: 2, borderRadius: 4 },
    dashed: { borderStyle: 'dashed' },
    inserted: { borderColor: color.text.secondary },
    saved: { backgroundColor: color.routine.showcase },
    boxQuiet: { borderColor: color.text.secondary },
    pressed: { opacity: 0.6 },
    grab: { cursor: 'grab' } as object,
    dragging: { zIndex: 5, opacity: 0.9 },
    upFrame: { zIndex: 5 },
    grabbing: { cursor: 'grabbing' } as object,
    grip: { position: 'absolute', top: 5, right: 6 },
    boxMore: { position: 'absolute', right: 4, bottom: 3, width: 24, height: 20, alignItems: 'center', justifyContent: 'center' },
    boxMoreHidden: { opacity: 0 },
    meta: { ...text.meta, color: color.text.primary, flexShrink: 1 },
    suggestInline: { color: color.text.secondary },
    metaPhone: { fontSize: 11, lineHeight: 15 },
    // Über dem Titel: Die Uhrzeit behält ihre Höhe, gekürzt wird der Titel
    metaKeep: { flexShrink: 0 },
    metaSuggested: { paddingRight: 22, color: color.text.secondary },
    suggestMark: {
      position: 'absolute',
      top: 5,
      right: 5,
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1.5,
      borderColor: color.text.secondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    more: {
      ...text.caption,
      color: color.text.secondary,
      paddingHorizontal: space[4],
    },
    // Titel kräftiger als die Uhrzeit, wie in Blatt F: hilft beim Überfliegen
    title: { ...text.body, fontFamily: font.medium, color: color.text.primary },
    titleShort: { ...text.small, fontFamily: font.medium, color: color.text.primary },
    titleCompact: { ...text.caption, fontFamily: font.medium, color: color.text.primary },
    quiet: { color: color.text.secondary },
    struck: { textDecorationLine: 'line-through' },
    small: { ...text.small },
    busy: {
      position: 'absolute',
      left: 2,
      right: 2,
      borderRadius: 6,
      backgroundColor: color.line.raised,
      paddingHorizontal: space[8],
      paddingTop: space[4],
    },
    busyLabel: { ...text.small, color: color.text.secondary },
    deadline: { position: 'absolute', left: 0, right: 0, zIndex: 1 },
    deadlineLine: { height: 2 },
    deadlineLabel: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[4],
      paddingTop: 2,
      paddingLeft: 2,
      paddingRight: 4,
    },
    // Die Beschriftung bleibt in ihrer Spalte und kürzt sich, statt über den Nachbartag zu laufen
    deadlineText: { flexShrink: 1, minWidth: 0 },
    // Text an derselben Kante wie im Kasten daneben: Rand 1 und Innenabstand des Kastens
    deadlineStack: { paddingTop: space[4], paddingHorizontal: 1 + space[8] },
    deadlineStackPhone: { paddingHorizontal: 1 + 6 },
    deadlineStackCompact: { paddingHorizontal: 1 + 3, paddingTop: 2 },
    ring: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
    importantDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.red },
    now: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: color.text.primary, zIndex: 2 },
    nowDot: { position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: color.text.primary },
  }),
);
