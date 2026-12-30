import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import type { DayRow, DaySign, DayView } from '@kiezcoins/daten/data/dayRows';
import { capitalize, isoWeekday, localDate } from '@kiezcoins/daten/data/reminderDates';
import { dropTime, yieldingRows } from '@kiezcoins/daten/data/dropTime';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { clockOf, minutesOf, SUGGEST_DEFAULT_MINUTES } from '@kiezcoins/daten/data/suggestTimes';
import { leaveAt, travelOf, type Travel } from '@kiezcoins/daten/data/travel';
import { t } from '@kiezcoins/sprache/texts';
import { ManageButton, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { splitEdit } from '@kiezcoins/ui/lib/actions';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Pill, pillLine } from '@kiezcoins/ui/components/Pill';
import { HandOutline } from '@kiezcoins/ui/components/HandOutline';
import { Tap } from '@kiezcoins/ui/components/Tap';
import { useHoldMenu } from '@kiezcoins/ui/lib/holdMenu';
import { Text } from '@kiezcoins/ui/components/T';
import { useLiftDrag, type DragTrack } from '@kiezcoins/ui/lib/liftDrag';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { color, fields, font, palette, radius, size, space, text, themed, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { Faces } from './CalendarSources';
import { PICK_COL, ROW_INSET, PickBox, PickSpace, pickClick, useKeyFocus, type LeftHow, type Selection } from './Pick';
import { useSwipeOn } from '../lib/swipeSetting';
import { swipeKinds, tickable, type SwipeKind } from '../lib/rowSwipe';

export { tickable };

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
  place,
  selection,
  yielded,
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
  /** Vorschläge greifen und einschieben; nur heute */
  place?: Place;
  /** Mehrere auswählen am Desktop (Entwurf 2026-12-30): ⌘- oder Strg-Klick, ⇧-Klick, „Auswählen“ im Menü */
  selection?: Selection;
  /** Vorschlag, der einer hineingeschobenen Aufgabe Platz gemacht hat: „Rückgängig“ an seiner Zeile */
  yielded?: Yielded;
}) {
  const blocks: Block[] = [];
  rows.forEach((row, i) => {
    if (i === nowAt) blocks.push({ key: 'now', kind: 'now', node: <NowLine time={now} /> });
    if (section && i === section.at) blocks.push({ key: 'section', kind: 'section', node: <SectionHead label={sectionLabel(section, rows)} /> });
    const way = travel ? travelOf(row, travel) : undefined;
    const line = i > 0 && i !== nowAt && i !== section?.at;
    // Unter einem Vorschlag ist die Linie gestrichelt: noch nicht fest (Blatt I)
    const dashed = line && !!rows[i - 1]?.suggestion;
    // Gelöscht oder auf morgen: an der Stelle der Zeile „Rückgängig“, wie im Stapel
    const how = selection?.left.get(row.key);
    if (how) {
      blocks.push({ key: row.key, kind: 'gone', node: <LeftRow how={how} title={row.title} time={row.time} until={!!row.until} line={line} onUndo={() => selection!.restore(row)} /> });
      return;
    }
    const can = !!selection?.can(row);
    blocks.push({
      key: row.key,
      kind: 'row',
      row,
      way: way?.minutes,
      node: (track, live, nudge) => (
        <>
          {/* Die Zeile „Losfahren“ gehört zum Termin darunter: Die Linie steht über ihr, nicht zwischen beiden */}
          {way && row.time ? <TravelLine time={row.time} travel={way} line={line} dashed={dashed} opened={!!openedId && row.id === openedId} /> : null}
          <Row row={row} line={line && !way} dashed={dashed} onOpen={onOpen} onJoin={onJoin} onTick={onTick} menu={menuOf?.(row) ?? []} desktop={!!desktop} opened={!!openedId && row.id === openedId} afterWay={!!way} track={track} live={live} nudge={nudge} selected={can && selection!.keys.has(row.key)} pick={can ? (how) => selection!.pick(row, how) : undefined} picking={!!selection?.keys.size} yielded={yielded?.keys.includes(row.key) ? yielded : undefined} />
        </>
      ),
    });
  });
  if (nowAt !== null && nowAt >= rows.length) blocks.push({ key: 'now', kind: 'now', node: <NowLine time={now} /> });
  return (
    <PickColumn.Provider value={!!desktop && !!selection}>
      <Blocks blocks={blocks} place={place} />
    </PickColumn.Provider>
  );
}

/** Wohin ein gegriffener Vorschlag darf und was beim Ablegen geschieht (Uhrzeit in Minuten seit Mitternacht) */
export type { LeftHow, Selection } from './Pick';

/**
 * Abhaken als Knöpfe (Maria Arkadieff, 2026-12-30: „On Hover muss es sich in einen Button oder so (oder in mehrere)
 * verwandeln, und das zeigt die wichtigsten Optionen“, Fassung 2: „ohne den 3D Effekt, gern animiert und der Kasten
 * … gleiche Linienstärke, wie die Linien des Buttons“). Höchstens eine Zeile zeigt ihre Knöpfe; ihr Platz in der Liste
 * liegt dann über den folgenden, damit der Kasten darüber steht, ohne sie zu verschieben.
 */
type TickPopState = { open: string | null; show: (key: string) => void; hide: (key: string) => void; touch: () => void };
const TickPop = createContext<TickPopState | null>(null);

/** So lange bleibt der Kasten, wenn die Maus vom Zeichen zu den Knöpfen wandert */
const POP_GRACE = 250;

/** Zweiter Knopf neben „Heute geschafft“: der nächste Schritt, wenn es heute nicht klappt */
const secondOf = (row: DayRow) => (row.suggestion ? 'notToday' : row.sign === 'habit' ? 'pauseDay' : 'tomorrow');
const SECOND_LABEL = { notToday: 'Heute nicht', pauseDay: 'Pausentag', tomorrow: 'Auf morgen' } as const;

/** Was einer hineingeschobenen Aufgabe Platz gemacht hat; „Rückgängig“ bringt alle gemeinsam zurück */
export type Yielded = { keys: string[]; by: string; undo: () => void };

export type Place = {
  can: (row: DayRow) => boolean;
  at: (row: DayRow, minute: number, yieldKeys?: string[]) => void;
  /** Weicht beim Hineinschieben: Vorschlag oder heute selbst Eingeschobenes */
  soft: (row: DayRow) => boolean;
  /** Frühestens: jetzt oder Tagesbeginn */
  from: number;
  /** Feierabend */
  end: number;
  /**
   * Mitrollen am Rand (Simulator 30.12.2026: lange Listen): `edge` sagt, ob der Finger oben (-1) oder unten (1) am
   * Rand steht, `by` rollt die Seite und gibt zurück, wie weit sie wirklich rollte
   */
  roll?: { edge: (pageY: number) => -1 | 0 | 1; by: (dy: number) => number };
};

/** So weit rollt die Seite je Schritt, wenn der Finger am Rand steht */
const ROLL_STEP = 12;
const ROLL_MS = 16;

type Block = {
  key: string;
  kind: 'row' | 'now' | 'section' | 'gone';
  row?: DayRow;
  /** Fahrzeit vor dem Termin, belegt wie der Termin */
  way?: number;
  node: ReactNode | ((track: DragTrack | undefined, live: Live | undefined, nudge: ((by: number) => void) | undefined) => ReactNode);
};

/** Bis zu so viel Bewegung gilt die Zeile als nur angehoben */
const STILL = 6;
/** Spätestens so lange vor dem Feierabend beginnt etwas Eingeschobenes */
const DROP_MIN = 15;

/** Während des Ziehens: wohin die Zeile käme */
type Live = { start: number; freeUntil?: number; yieldKeys?: string[]; yieldTitles?: string[] };

/**
 * Vorschlag greifen und einschieben (Maria Arkadieff, 2026-12-29: „Vorschläge kann ich selbst verschieben wenn ich
 * möchte“, „einschieben geht über greifen und schieben. Das animiert“). Halten hebt die Zeile an wie die Karten in
 * KiezCoins, sie folgt dem Finger, die anderen Zeilen weichen ihr aus, und Uhrzeit und „frei bis“ zeigen schon, wohin
 * sie käme. Die Uhrzeit ergibt sich aus der Lücke, in der sie liegt (`dropTime`): oben gleich nach dem Eintrag
 * darüber, weiter unten in Viertelstunden wie im Raster am Desktop. Nur nach der Linie mit der Uhrzeit und vor
 * „Ohne Uhrzeit“ oder „Morgen zu tun“. Loslassen schiebt ein, gemerkt auf dem Gerät wie „Um … einschieben“.
 */
function Blocks({ blocks, place }: { blocks: Block[]; place?: Place }) {
  const reduce = useReduceMotion();
  const native = Platform.OS !== 'web';
  // Nur die Höhen: Die Lage ergibt sich aus der Reihenfolge. Im Browser meldet onLayout nur Größenänderungen, nach
  // dem Einschieben stünde die Lage sonst noch auf dem alten Platz.
  const heights = useRef(new Map<string, number>()).current;
  const shifts = useRef(new Map<string, { value: Animated.Value; to: number }>()).current;
  const [live, setLive] = useState<(Live & { key: string }) | null>(null);
  const shiftOf = (key: string) => {
    let s = shifts.get(key);
    if (!s) shifts.set(key, (s = { value: new Animated.Value(0), to: 0 }));
    return s;
  };
  const unshift = () => {
    for (const s of shifts.values()) {
      s.value.stopAnimation();
      s.value.setValue(0);
      s.to = 0;
    }
  };

  const landing = (row: DayRow, dy: number) => {
    const layouts = new Map<string, { y: number; h: number }>();
    let y = 0;
    for (const b of blocks) {
      const h = heights.get(b.key) ?? 0;
      layouts.set(b.key, { y, h });
      y += h;
    }
    const me = layouts.get(row.key);
    const from = blocks.findIndex((b) => b.key === row.key);
    if (!me || from < 0 || !place) return null;
    // Gerade angehoben, noch kaum bewegt: Die Zeile behält ihre Uhrzeit, sonst spränge sie schon beim Anheben
    if (Math.abs(dy) < STILL && row.time) return { start: minutesOf(row.time), freeUntil: row.suggestion?.freeUntil, moved: new Map<string, number>(), to: 0 };
    const others = blocks.filter((b) => b.key !== row.key);
    const center = (b: Block) => {
      const l = layouts.get(b.key);
      return l ? l.y + l.h / 2 : 0;
    };
    const c = me.y + me.h / 2 + dy;
    let at = others.findIndex((b) => center(b) > c);
    if (at < 0) at = others.length;
    // Nur nach der Linie mit der Uhrzeit und vor der Überschrift unten
    const nowAt = others.findIndex((b) => b.kind === 'now');
    const sectionAt = others.findIndex((b) => b.kind === 'section');
    const high = sectionAt >= 0 ? sectionAt : others.length;
    at = Math.min(Math.max(at, nowAt + 1), high);
    const top = at > 0 ? center(others[at - 1]) : me.y;
    const bottom = at < others.length ? center(others[at]) : top + 2 * me.h;
    // Was da steht, belegt seine Zeit, auch ein anderer Vorschlag mit seiner Dauer: Sonst stünde „10:45“ unter „11:15“
    const timed = (bs: Block[]) =>
      bs.flatMap((b) =>
        b.row?.time ? [{ ...b.row, travel: b.way, endTime: b.row.suggestion ? clockOf(b.row.suggestion.start + b.row.suggestion.length) : b.row.endTime }] : [],
      );
    const t = dropTime({
      above: timed(others.slice(0, at)),
      below: timed(others.slice(at, high)),
      length: row.suggestion?.length ?? row.minutes ?? SUGGEST_DEFAULT_MINUTES,
      from: place.from,
      end: place.end,
      fraction: bottom > top ? (c - top) / (bottom - top) : 0,
    });
    // Wer zwischen alter und neuer Stelle liegt, rückt um die Höhe der Zeile; die Zeile gleitet um deren Höhe
    const moved = new Map<string, number>();
    let to = 0;
    for (let i = Math.min(from, at); i < Math.max(from, at); i++) {
      const h = layouts.get(others[i].key)?.h ?? 0;
      moved.set(others[i].key, at > from ? -me.h : me.h);
      to += at > from ? h : -h;
    }
    // Eine Aufgabe hineingeschoben (auch schon Eingeschobenes, nicht ein Vorschlag selbst): Was weich ist und auf ihrer
    // Zeit liegt, macht ihr Platz, alle zusammen (`yieldingRows`)
    const hits = row.suggestion ? [] : yieldingRows(others.slice(0, high).flatMap((b) => (b.row ? [b.row] : [])), t.start, row.minutes ?? SUGGEST_DEFAULT_MINUTES, place.soft);
    const yieldKeys = hits.length ? hits.map((h) => h.key) : undefined;
    return { start: t.start, freeUntil: yieldKeys ? undefined : (t.freeUntil as number | undefined), moved, to, yieldKeys, yieldTitles: yieldKeys ? hits.map((h) => h.title) : undefined };
  };

  // Mitrollen: wie weit die Seite seit dem Anheben gerollt ist; die Zeile bleibt dabei unter dem Finger
  const roll = useRef<{ since: number; dy: number; edge: number; timer: ReturnType<typeof setInterval> | null }>({ since: 0, dy: 0, edge: 0, timer: null });
  const stopRoll = () => {
    if (roll.current.timer) clearInterval(roll.current.timer);
    roll.current.timer = null;
  };
  const trackOf = (row: DayRow): DragTrack | undefined => {
    if (!place?.can(row)) return undefined;
    const follow = (dy: number) => {
      const l = landing(row, dy + roll.current.since);
      if (!l) return;
      for (const b of blocks) {
        if (b.key === row.key) continue;
        const s = shiftOf(b.key);
        const to = l.moved.get(b.key) ?? 0;
        if (s.to === to) continue;
        s.to = to;
        if (reduce) s.value.setValue(to);
        else Animated.timing(s.value, { toValue: to, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
      }
      setLive((v) =>
        v?.key === row.key && v.start === l.start && v.freeUntil === l.freeUntil && v.yieldKeys?.join() === l.yieldKeys?.join()
          ? v
          : { key: row.key, start: l.start, freeUntil: l.freeUntil, yieldKeys: l.yieldKeys, yieldTitles: l.yieldTitles },
      );
    };
    return {
      reduce,
      move: (dy, pageY) => {
        if (dy === 0 && !roll.current.timer) roll.current.since = 0;
        roll.current.dy = dy;
        const edge = pageY !== undefined && place?.roll ? place.roll.edge(pageY) : 0;
        roll.current.edge = edge;
        if (!edge) stopRoll();
        else if (!roll.current.timer)
          roll.current.timer = setInterval(() => {
            const got = place?.roll?.by(roll.current.edge * ROLL_STEP) ?? 0;
            if (!got) return stopRoll();
            roll.current.since += got;
            shiftOf(row.key).value.setValue(roll.current.since);
            follow(roll.current.dy);
          }, ROLL_MS);
        follow(dy);
      },
      end: (dy) => {
        stopRoll();
        const since = roll.current.since;
        roll.current.since = 0;
        const l = landing(row, dy + since);
        // Wieder an der alten Stelle zur alten Uhrzeit: nichts ändert sich
        if (!l || (l.to === 0 && row.time && l.start === minutesOf(row.time))) {
          unshift();
          setLive(null);
          return null;
        }
        return {
          // Die Zeile steht schon um das Gerollte verschoben; sie gleitet auf ihren Platz in der Liste
          to: l.to - since,
          done: () => {
            unshift();
            setLive(null);
            place?.at(row, l.start, l.yieldKeys);
          },
        };
      },
      cancel: () => {
        stopRoll();
        roll.current.since = 0;
        unshift();
        setLive(null);
      },
    };
  };
  const nudgeOf = (row: DayRow) =>
    place?.can(row) && row.time ? (by: number) => place.at(row, Math.min(Math.max(minutesOf(row.time as string) + by, place.from), place.end - DROP_MIN)) : undefined;

  const [popKey, setPopKey] = useState<string | null>(null);
  const inside = useRef(false);
  const pop = useMemo<TickPopState>(() => ({ open: popKey, show: setPopKey, hide: (key) => setPopKey((k) => (k === key ? null : k)), touch: () => (inside.current = true) }), [popKey]);
  return (
    <TickPop.Provider value={pop}>
    {/* Mit dem Finger schließt ein Tipp daneben die offenen Knöpfe; Tipps auf Zeichen und Knöpfe melden sich vorher */}
    <View
      onTouchStart={() => {
        if (!inside.current) setPopKey(null);
        inside.current = false;
      }}
    >
      {blocks.map((b) => (
        <Animated.View
          key={b.key}
          onLayout={(e: LayoutChangeEvent) => heights.set(b.key, e.nativeEvent.layout.height)}
          style={[{ transform: [{ translateY: shiftOf(b.key).value }] }, b.kind === 'now' && styles.nowSlot, live?.key === b.key && styles.liftedSlot, popKey === b.key && styles.popSlot, !!live?.yieldKeys?.includes(b.key) && styles.yielding]}
        >
          {typeof b.node === 'function' ? b.node(b.row ? trackOf(b.row) : undefined, live?.key === b.key ? live : undefined, b.row ? nudgeOf(b.row) : undefined) : b.node}
        </Animated.View>
      ))}
    </View>
    </TickPop.Provider>
  );
}

const SECTION: Record<NonNullable<DayView['section']>['kind'], (from: string) => string> = {
  tomorrow: () => t('Morgen zu tun'),
  later: (time) => t('Ab {time}', { time }),
  // Ohne Vorschlag (Blatt I): nichts frei, heute nicht oder ausgeschaltet
  untimed: () => t('Ohne Uhrzeit'),
};

/**
 * Hat unter „Ohne Uhrzeit“ etwas einen Vorschlag für einen der nächsten Tage, heißt die Überschrift „Heute nicht
 * erledigt / verschoben“ (Maria Arkadieff, 2026-12-30, Pin auf das Mockup „Vorschlag für die nächsten freien Tage“)
 */
export function sectionLabel(section: NonNullable<DayView['section']>, rows: readonly DayRow[]): string {
  if (section.kind === 'untimed' && rows.slice(section.at).some((r) => r.later)) return t('Heute nicht erledigt / verschoben');
  return SECTION[section.kind](section.from ?? '');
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

/** „Losgehen“ zu Fuß, sonst „Losfahren“ */
export const setOffText = (w: Travel) => (w.mode === 'walk' ? t('Losgehen') : t('Losfahren'));

/** Wie man hinkommt, für die Zeile „Losfahren“ und den Pfeil im Raster */
export const travelText = (w: Travel) => `${w.estimated ? t('ca. {count} Min.', { count: w.minutes }) : t('{count} Min.', { count: w.minutes })} ${t(MODE[w.mode])}`;
const MODE: Record<Travel['mode'], string> = { transit: 'mit Öffentlichen', bike: 'mit dem Rad', car: 'mit dem Auto', walk: 'zu Fuß' };

/** „12:12 Losfahren · 18 Min. mit Öffentlichen“ (Blatt F): leise Zeile direkt über dem Termin */
function TravelLine({ time, travel, line, dashed, opened }: { time: string; travel: Travel; line: boolean; dashed?: boolean; opened?: boolean }) {
  const timeCol = useTimeCol();
  const stacked = useStacked();
  return (
    <View style={[styles.way, stacked && styles.wrap, line && styles.rowLine, dashed && styles.dashedLine, opened && styles.opened, opened && styles.wayOpened]}>
      <View style={timeCol}>
        <Text noTranslate maxFontSizeMultiplier={TIME_SCALE} style={[styles.time, styles.wayText]}>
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

/**
 * Spalte der Uhrzeiten wächst mit der Systemschrift: 64 passt „07:30“ bei normaler Schrift. Bei sehr großer Schrift
 * brach die Zeit sonst in „07:“ und „30“ um (iPhone-Simulator, 2026-12-30).
 */
function useTimeCol(ownPick = false) {
  const { fontScale } = useWindowDimensions();
  // Zeilen mit eigener Spalte fürs Kästchen (`pickLead`) bekommen die Zeit ohne Einzug
  const pickCol = useContext(PickColumn) && !ownPick;
  if (fontScale >= STACK_FROM) return [styles.timeCol, styles.timeStacked, pickCol && { paddingLeft: PICK_COL }];
  const width = fontScale > 1 ? Math.ceil(TIME_COL * fontScale) : TIME_COL;
  return [styles.timeCol, fontScale > 1 && { width }, pickCol && { width: width + PICK_COL, paddingLeft: PICK_COL }];
}

/**
 * Kästchen zum Auswählen am Desktop in einer eigenen Spalte am Anfang jeder Zeile, an der Kante der Überschriften;
 * die Uhrzeit rückt dauerhaft dahinter, damit beim Drüberfahren nichts springt (Maria Arkadieff, 2026-12-30: „Die
 * Checkbox ist außerhalb des Grids“, Wahl „Eigene Spalte vorn“ statt Kästchen in der Uhrzeit-Spalte). Ohne Auswählen
 * (Handy, Stapel) keine Spalte.
 */
const PickColumn = createContext(false);

/**
 * Ab den Größen der Bedienungshilfen (über „Sehr groß“, RN-fontScale 1,35) steht die Uhrzeit über dem Titel, nicht
 * daneben: Der Titel hat dann die ganze Breite und bricht nicht mitten im Wort („Blutabnahm/e“, Simulator am Mac,
 * 2026-12-30). So stapelt auch iOS nebeneinanderliegende Teile bei großer Schrift.
 */
const STACK_FROM = 1.5;
function useStacked() {
  return useWindowDimensions().fontScale >= STACK_FROM;
}
const TIME_COL = 64;
/**
 * Uhrzeiten wachsen höchstens auf das 1,5-Fache: Sie sind Zahlen in fester Breite und bleiben auch über dem Titel
 * leiser als er (Simulator am Mac, 2026-12-30).
 */
const TIME_SCALE = 1.5;
/** Titel und Unterzeile wachsen mit der Systemschrift deutlich mit, aber nur so weit, dass übliche lange Wörter
 *  („Blutabnahme“, „Elternabend“) am iPhone in eine Zeile passen; ab der größten Stufe brachen sie sonst mitten im Wort
 *  (Simulator am Mac, 2026-12-30). Was dann nicht passt, kürzt die dritte Zeile mit „…“. */
const TITLE_SCALE = 1.6;

function NowLine({ time }: { time: string }) {
  const { fontScale } = useWindowDimensions();
  // Bei großer Schrift ist die Uhrzeit höher als die 16 der Linie: Die Zeile wächst dann mit, statt dass die nächste
  // Uhrzeit sie verdeckt (iPhone-Simulator, 2026-12-30)
  const grow = fontScale > 1 ? { height: Math.ceil(16 * Math.min(fontScale, TIME_SCALE)) } : null;
  const pickCol = useContext(PickColumn);
  return (
    <View style={[styles.now, grow, pickCol && { paddingLeft: PICK_COL }]} accessibilityLabel={t('Jetzt, {time}', { time })}>
      <Text noTranslate maxFontSizeMultiplier={TIME_SCALE} style={[styles.time, styles.nowTime]}>
        {time}
      </Text>
      <View style={styles.nowLine} />
    </View>
  );
}

/** Feste Termine (eigene, verbundene, gemerkte, aus Gruppen) mit Uhrzeit: Zeit fett (Maria Arkadieff, 2026-12-30: „feste termine fett“) */
const fixed = (row: DayRow) => !!row.time && !row.until && !row.suggestion && (row.sign === 'termin' || row.sign === 'linked' || row.sign === 'saved');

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
  /** Greifen und einschieben (nur Vorschläge und heute Eingeschobenes) */
  track?: DragTrack;
  /** Während des Ziehens: neue Uhrzeit und „frei bis“ */
  live?: Live;
  /** Vorleseprogramme: um so viele Minuten früher oder später einschieben */
  nudge?: (by: number) => void;
  selected?: boolean;
  pick?: (how: 'toggle' | 'range') => void;
  /** Es ist schon etwas ausgewählt: ein einfacher Klick wählt weiter aus, statt zu öffnen */
  picking?: boolean;
  /** Am Desktop: Bearbeiten als Stift links neben •••, nicht im Menü (Regel Stift und drei Punkte, `splitEdit`) */
  edit?: ActionItem;
  yielded?: Yielded;
};

/**
 * Menü an der Zeile (2026-12-29, Prüfung Kalender: absagen und löschen ging nicht): Halten öffnet es wie an den Karten
 * in KiezCoins, am Desktop zusätzlich ••• am Zeilenende, das beim Darüberfahren erscheint und seinen Platz immer hält,
 * damit die Titel nicht springen. Eine Zeile ohne Formular (verbundener Kalender) öffnet das Menü auch beim Tippen.
 */
function Row(props: RowProps) {
  // Am Desktop steht Bearbeiten als Stift, am Handy bleibt es im Menü hinter Halten (dort gibt es kein Darüberfahren)
  const { edit, menu } = props.desktop ? splitEdit(props.menu) : { edit: undefined, menu: props.menu };
  const own = { ...props, menu, edit };
  if (!menu.length) return <RowBody {...own} />;
  return (
    <ManageButton
      items={menu}
      label="Mehr zu diesem Eintrag"
      trigger={(open) => <RowBody {...own} openMenu={open} />}
    />
  );
}

/**
 * Greifen und Menü an derselben Zeile (2026-12-29): An einem Vorschlag und an heute Eingeschobenem hebt Halten die
 * Zeile an, statt das Menü zu öffnen. Wer nicht zieht und loslässt, bekommt das Menü wie bisher, so wie Apple es beim
 * Halten vorsieht: Halten zeigt das Menü, Ziehen nimmt das Element mit. Ein Vorschlag öffnet seine Wahl ohnehin schon
 * beim Tippen. Wischen ohne Halten bleibt frei fürs Abhaken (Plan Wischen im Tag).
 */
function RowBody({ row, line, dashed, onOpen, onJoin, onTick, menu, desktop, opened, afterWay, openMenu, track, live, nudge, selected, pick, picking, edit, yielded }: RowProps & { openMenu?: () => void }) {
  const pickCol = useContext(PickColumn);
  const stacked = useStacked();
  // Bei großer Schrift füllt die Zeit den Rest der Zeile neben dem Kästchen statt die ganze Breite
  const timeCol = [...useTimeCol(true), pickCol && stacked && styles.timeInLead];
  // Angehoben und ohne Ziehen losgelassen: zurück an den Platz, dann das Menü
  const still = () => {
    track?.cancel?.();
    openMenu?.();
  };
  const reduce = useReduceMotion();
  const hold = useHoldMenu(track ? undefined : openMenu);
  const swipeOn = useSwipeOn();
  const swipe = desktop || !swipeOn ? {} : swipeOf(row, { onTick, onOpen });
  const drag = useLiftDrag(
    { right: swipe.right?.run, left: swipe.left?.run },
    { hold: !!track, track: track && { ...track, still }, reduce },
  );
  const [hover, setHover] = useState(false);
  // Über ••• verlässt die Maus die Fläche dahinter; ••• bleibt trotzdem sichtbar
  const [hoverMore, setHoverMore] = useState(false);
  const [hoverEdit, setHoverEdit] = useState(false);
  const [hoverPick, setHoverPick] = useState(false);
  const keyFocus = useKeyFocus();
  const hovered = hover || hoverMore || hoverEdit || hoverPick;
  const boxShown = !!desktop && !!pick && (hovered || !!picking || !!selected);
  const [hoverSign, setHoverSign] = useState(false);
  const tick = useTickPop(row, onTick, menu, reduce);
  // Gedrückt wie bisher: die ganze Zeile wird blasser
  const [down, setDown] = useState(false);
  const quiet = row.past || !!row.waiting;
  const ink = quiet ? color.text.secondary : color.text.primary;
  // Frist mit Uhrzeit wie im Raster (`gridDays`: until && time)
  const frist = !!row.until && !!row.time;
  // Verbundene und gemerkte Termine lassen sich hier nur lesen
  const opens = row.source === 'reminder' || row.source === 'group' || row.source === 'event';
  // Ein Vorschlag öffnet die Wahl, nicht das Formular (Blatt I: „Vorschlag antippen · von selbst ändert sich nichts“)
  const press = opens && !row.suggestion ? () => onOpen(row) : openMenu;
  // Haken, „Bin dabei“ und ••• sind eigene Knöpfe. Im Web wird jeder Pressable mit Rolle zu <button>, und ein Knopf
  // darf keinen Knopf enthalten (2026-12-29, Abgleich mit den Entwürfen). Deshalb liegt die Fläche, die den Eintrag
  // öffnet, als eigener Knopf hinter der Zeile; Zeit und Titel lassen Tippen zu ihr durch, die drei Knöpfe liegen darüber.
  // Angehoben liegt die Zeile wie ein Zettel auf Papier über den anderen, etwas größer (Karten in KiezCoins: 1,04)
  const scale = drag.lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] });
  const time = live ? clockOf(live.start) : row.time;
  // Vorleseprogramme: dasselbe wie Wischen und Einschieben, ohne Geste
  const actions = [
    ...(swipe.right ? [{ name: 'swipeRight', label: swipe.right.label }] : []),
    ...(swipe.left ? [{ name: 'swipeLeft', label: swipe.left.label }] : []),
    ...(nudge ? [{ name: 'earlier', label: t('15 Minuten früher') }, { name: 'later', label: t('15 Minuten später') }] : []),
  ];
  const act = (name: string) => {
    if (name === 'swipeRight') swipe.right?.run();
    else if (name === 'swipeLeft') swipe.left?.run();
    else nudge?.(name === 'earlier' ? -15 : 15);
  };
  const timeView = (
    <View pointerEvents="none" style={timeCol}>
      {row.until ? (
        <Text maxFontSizeMultiplier={TIME_SCALE} style={[styles.time, styles.until, frist && !quiet && { color: color.text.primary }]}>bis</Text>
      ) : null}
      {time ? (
        <Text noTranslate maxFontSizeMultiplier={TIME_SCALE} style={[styles.time, fixed(row) && styles.timeFixed, { color: (quiet || row.suggestion) && !live ? color.text.secondary : color.text.primary }]}>
          {time}
        </Text>
      ) : null}
    </View>
  );
  const body = (
    <Animated.View
      {...(drag.on ? drag.handlers : {})}
      onTouchEnd={drag.on ? drag.touchEnd : undefined}
      onTouchCancel={drag.on ? drag.touchEnd : undefined}
      style={[
        styles.row,
        stacked && styles.wrap,
        line && styles.rowLine,
        line && dashed && styles.dashedLine,
        // Frist: dieselbe Linie wie im Raster (2, bei „Sehr wichtig“ rot), „bis 18:00“ bleibt daneben lesbar
        frist && [styles.fristLine, { borderTopColor: row.important && !quiet ? palette.red : ink }],
        opened && styles.opened,
        selected && styles.selected,
        // ⇧-Klick markiert sonst im Browser den Text dazwischen
        desktop && pick && ({ userSelect: 'none' } as object),
        opened && afterWay && styles.rowAfterWay,
        down && !drag.lifted && !live && styles.pressed,
        ((drag.lifted && !drag.swiping) || live) && styles.lifted,
        // Gewischt deckt die Zeile die Fläche dahinter ab, die sie freigibt
        drag.swiping && styles.swiping,
        drag.on && { transform: [{ translateX: drag.pos.x }, { translateY: drag.pos.y }, { scale }] },
      ]}
    >
      <Pressable
        onPress={(e) => {
          if (desktop && pickClick(e, !!picking, pick)) return;
          drag.press(press)();
        }}
        onLongPress={hold.onLongPress}
        delayLongPress={400}
        onPressIn={(e) => {
          setDown(true);
          drag.pressIn(e);
        }}
        onPressOut={(e) => {
          setDown(false);
          drag.pressOut(e);
          hold.onPressOut?.(e);
        }}
        accessibilityActions={actions.length ? actions : undefined}
        onAccessibilityAction={actions.length ? (e) => act(e.nativeEvent.actionName) : undefined}
        onHoverIn={desktop ? () => setHover(true) : undefined}
        onHoverOut={desktop ? () => setHover(false) : undefined}
        disabled={!press}
        accessibilityRole={press ? 'button' : undefined}
        accessibilityLabel={press ? capitalize(row.title) : undefined}
        // Fokus im Browser: Nach einem Mausklick zeigte der Browser einen dunklen eckigen Rahmen auf den Trennlinien
        // (Maria Arkadieff, 2026-12-30, Bild der Zeile). Jetzt nur bei Tastatur (:focus-visible), mit runden Ecken genau
        // um die Fläche der Zeile samt Kästchen-Spalte, also dieselbe Fläche wie Auswahl und offener Eintrag.
        // Die allgemeine Fokus-Linie aus index.html (2 außerhalb) läge hier neben der Fläche und doppelt auf den
        // Trennlinien, deshalb schaltet die Zeile sie für sich ab (Inline-Stil, die Regel in index.html gewinnt sonst).
        onFocus={keyFocus.onFocus}
        onBlur={keyFocus.onBlur}
        style={[StyleSheet.absoluteFill, keyFocus.ring]}
      />
      {/* Auswählen am Desktop (Maria Arkadieff, 2026-12-30: „Checkbox beim Drüberfahren passt“): in der eigenen Spalte
          vor der Uhrzeit (PickColumn), weit weg vom Zeichen zum Abhaken. Erscheint beim Darüberfahren
          und mit Tastatur-Fokus, steht, solange etwas ausgewählt ist. Ausgewählt in der Textmarker-Farbe der Zeile. */}
      {pickCol ? (
        // Spalte des Kästchens und Uhrzeit nebeneinander (Flex); bei großer Schrift stehen beide zusammen auf einer Zeile
        <View style={[styles.pickLead, stacked && styles.pickLeadStacked]}>
          {desktop && pick ? <PickBox shown={boxShown} selected={!!selected} name={capitalize(row.title)} pick={pick} onHover={setHoverPick} /> : <PickSpace />}
          {timeView}
        </View>
      ) : (
        timeView
      )}
      {/* Das Fragezeichen bleibt am Vorschlag (Maria Arkadieff, 2026-12-30: „semantischer Hinweis für optionale Zeit“);
          es hakt ab wie der Kreis an jeder anderen Aufgabe, beim Darüberfahren wird sein Ring dunkler */}
      {row.suggestion && onTick ? (
        <Tap
          {...tick.sign(desktop, setHoverSign)}
          hitSlop={12}
          accessibilityLabel={t('{name}: erledigt', { name: row.title })}
          style={styles.signCol}
        >
          <SuggestSign hot={hoverSign || tick.open} />
        </Tap>
      ) : row.suggestion ? (
        <View pointerEvents="none" style={styles.signCol}>
          <SuggestSign />
        </View>
      ) : onTick && tickable(row) ? (
        <Tap
          {...tick.sign(desktop, setHoverSign)}
          hitSlop={12}
          accessibilityLabel={t(row.done ? '{name}: erledigt, tippen nimmt es zurück' : '{name}: erledigt', { name: row.title })}
          style={styles.signCol}
        >
          {(hoverSign || tick.open) && !row.done ? <HotSign sign={row.sign} /> : <Sign sign={row.done && row.sign === 'aufgabe' ? 'aufgabeDone' : row.sign} quiet={quiet && !row.done} important={row.important} />}
        </Tap>
      ) : (
        <View pointerEvents="none" style={styles.signCol}>
          <Sign sign={row.sign} quiet={quiet} important={row.important} />
        </View>
      )}
      {tick.node}
      <View pointerEvents="none" style={styles.body}>
        <Text noTranslate numberOfLines={3} maxFontSizeMultiplier={TITLE_SCALE} style={[styles.title, { color: ink }, row.cancelled && styles.struck]}>
          {capitalize(row.title)}
        </Text>
        {live || subOf(row, yielded?.by) ? (
          // „Hat Platz gemacht für …“ neben „Rückgängig“ ganz lesbar, auch bei größter Schrift (Simulator 30.12.: abgeschnitten)
          <Text noTranslate numberOfLines={yielded && !live ? undefined : 2} maxFontSizeMultiplier={TITLE_SCALE} style={styles.sub}>
            {live ? liveSub(row, live) : subOf(row, yielded?.by)}
          </Text>
        ) : null}
      </View>
      {/* Ist dabei (Blatt F): Dein Profilkreis wie in Deine Kalender */}
      {row.group?.me && !quiet ? (
        <View style={styles.trail}>
          <Faces people={[{ userId: 'me', handle: row.group.me }]} small />
        </View>
      ) : null}
      {yielded ? (
        <View style={styles.trail}>
          <Pill label="Rückgängig" small onPress={yielded.undo} />
        </View>
      ) : null}
      {row.group?.myAnswer === 'open' && !quiet ? (
        <View style={styles.trail}>
          <Pill label="Bin dabei" small onPress={() => onJoin(row)} />
        </View>
      ) : null}
      {desktop && edit ? (
        <Pressable
          // Wie ein Klick auf den Eintrag (Maria Arkadieff, 2026-12-30: „der Stift ist trotzdem da, kann aber denselben
          // Effekt haben wie einfach Klick auf das Item“)
          onPress={press ?? edit.onPress}
          hitSlop={8}
          onHoverIn={() => setHoverEdit(true)}
          onHoverOut={() => setHoverEdit(false)}
          accessibilityRole="button"
          accessibilityLabel={t('{name} bearbeiten', { name: capitalize(row.title) })}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, !hovered && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="pencil" color={ink} size={size.icon} />
        </Pressable>
      ) : null}
      {desktop && openMenu ? (
        <Pressable
          onPress={openMenu}
          hitSlop={8}
          onHoverIn={() => setHoverMore(true)}
          onHoverOut={() => setHoverMore(false)}
          accessibilityRole="button"
          accessibilityLabel={t('Mehr zu diesem Eintrag')}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, edit && styles.moreAfterEdit, !hovered && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="more" color={ink} size={size.icon} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
  if (!swipe.right && !swipe.left) return body;
  return (
    <SwipeFields drag={drag} right={swipe.right?.label} left={swipe.left?.label}>
      {body}
    </SwipeFields>
  );
}

/**
 * Hinter einer wischbaren Zeile: rechts gewischt grün mit „Erledigt“, links Tinte mit 10 % und das Wort der Richtung.
 * Die Fläche erscheint erst mit der Bewegung, die Zeile gibt sie frei (Plan Wischen im Tag, Bild 2026-12-29, Maria:
 * „gut“). Auch für den Stapel (`StackList`), damit beide Ansichten gleich wischen.
 */
export function SwipeFields({ drag, right, left, children }: { drag: { pos: { x: Animated.Value }; swiping: boolean }; right?: string; left?: string; children: ReactNode }) {
  const rightShown = drag.pos.x.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const leftShown = drag.pos.x.interpolate({ inputRange: [-1, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <View style={drag.swiping && styles.swipeClip}>
      {right ? (
        <Animated.View pointerEvents="none" style={[styles.field, styles.fieldDone, { opacity: rightShown }]}>
          <Text style={[styles.fieldLabel, styles.fieldLabelDone]}>{right}</Text>
        </Animated.View>
      ) : null}
      {left ? (
        <Animated.View pointerEvents="none" style={[styles.field, styles.fieldBack, { opacity: leftShown }]}>
          <Text style={styles.fieldLabel}>{left}</Text>
        </Animated.View>
      ) : null}
      {children}
    </View>
  );
}

type Swipe = { label: string; run: () => void };

/**
 * An der Stelle einer ausgewählten Zeile, nachdem sie gelöscht oder auf morgen gelegt ist, so hoch wie eine Zeile:
 * Uhrzeit und Titel leise, gelöscht durchgestrichen wie `Gone` im Stapel, auf morgen mit „Auf morgen“ darunter; rechts
 * „Rückgängig“.
 */
function LeftRow({ how, title, time, until, line, onUndo }: { how: LeftHow; title: string; time?: string; until: boolean; line: boolean; onUndo: () => void }) {
  const name = capitalize(title);
  const timeCol = useTimeCol();
  const stacked = useStacked();
  return (
    <View style={[styles.row, stacked && styles.wrap, styles.goneRow, line && styles.rowLine]}>
      <View style={[timeCol, styles.goneTime]}>
        {time ? (
          <Text noTranslate maxFontSizeMultiplier={TIME_SCALE} style={[styles.time, styles.until]}>
            {until ? `bis ${time}` : time}
          </Text>
        ) : null}
      </View>
      <View style={styles.signCol} />
      <View style={styles.body} accessible accessibilityLiveRegion="polite" accessibilityLabel={how === 'deleted' ? t('„{name}“ gelöscht', { name }) : how === 'paused' ? t('„{name}“ Pausentag', { name }) : t('„{name}“ auf morgen', { name })}>
        <Text noTranslate numberOfLines={1} maxFontSizeMultiplier={TITLE_SCALE} style={[styles.title, styles.goneTitle, how === 'deleted' && styles.struck]}>
          {name}
        </Text>
        {how === 'moved' ? <Text style={styles.sub}>Auf morgen</Text> : how === 'paused' ? <Text style={styles.sub}>Pausentag</Text> : null}
      </View>
      <View style={styles.trail}>
        <Pill label="Rückgängig" small onPress={onUndo} />
      </View>
    </View>
  );
}

/** Wörter und Handlungen zu `swipeKinds` (`lib/rowSwipe.ts`) */
function swipeOf(row: DayRow, on: { onTick?: (row: DayRow) => void; onOpen: (row: DayRow) => void }): { right?: Swipe; left?: Swipe } {
  const kinds = swipeKinds(row, !!on.onTick);
  const of = (kind?: SwipeKind): Swipe | undefined =>
    kind === 'edit'
      ? { label: t('Bearbeiten'), run: () => on.onOpen(row) }
      : kind
        ? { label: t(kind === 'done' ? 'Erledigt' : 'Nicht erledigt'), run: () => on.onTick?.(row) }
        : undefined;
  return { right: of(kinds.right), left: of(kinds.left) };
}

/** Beim Ziehen: „Vorschlag · 30 Min. · frei bis 15:00“ zur Stelle, an der die Zeile gerade liegt */
function liveSub(row: DayRow, live: Live): string {
  const length = row.suggestion?.length ?? row.minutes ?? SUGGEST_DEFAULT_MINUTES;
  const free = live.freeUntil !== undefined ? t('frei bis {time}', { time: clockOf(live.freeUntil) }) : '';
  // Ein Vorschlag an dieser Stelle weicht (Maria Arkadieff, 2026-12-30: „eins reinschieben und dafür fliegt dann halt eins raus“)
  if (live.yieldTitles?.length === 1) return [t('eingeschoben'), t('{count} Min.', { count: length }), t('„{name}“ macht Platz', { name: capitalize(live.yieldTitles[0]) })].join(' · ');
  if (live.yieldTitles?.length) return [t('eingeschoben'), t('{count} Min.', { count: length }), t('{count} Einträge machen Platz', { count: live.yieldTitles.length })].join(' · ');
  return [row.suggestion ? t('Vorschlag') : t('eingeschoben'), t('{count} Min.', { count: length }), free].filter(Boolean).join(' · ');
}

/** Heute kein Platz: „Vorschlag morgen · 09:30 · 60 Min.“, weiter weg „Vorschlag Sa. 2.1. · …“ */
function laterText(l: NonNullable<DayRow['later']>): string {
  const [y, m, d] = l.day.split('-').map(Number);
  const n = new Date();
  const tomorrow = localDate(new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1)) === l.day;
  const when = tomorrow ? t('morgen') : `${weekdayShort(isoWeekday(new Date(y, m - 1, d)))} ${d}.${m}.`;
  return [t('Vorschlag {when}', { when }), clockOf(l.start), t('{count} Min.', { count: l.length })].join(' · ');
}

/** Zweite Zeile: woher und wo, Ende, Art */
function subOf(row: DayRow, yieldedBy?: string): string {
  // Vorschlag (Blatt I): „Vorschlag · 15 Min. · frei bis 15:00“
  if (row.suggestion) return [t('Vorschlag'), t('{count} Min.', { count: row.suggestion.length }), t('frei bis {time}', { time: clockOf(row.suggestion.freeUntil) })].join(' · ');
  // Hat einer hineingeschobenen Aufgabe Platz gemacht (Maria Arkadieff, 2026-12-30)
  // Auch nach Feierabend, wo es unter „Morgen zu tun“ oder als Frist steht (Simulator 30.12., 21:02)
  if (yieldedBy) return t('Hat Platz gemacht für „{name}“', { name: capitalize(yieldedBy) });
  if (row.unplanned && row.later) return laterText(row.later);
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
/** Erledigt und offen zum Abhaken: groß genug für den Haken, passt in die Spalte der Zeichen (18) */
const DONE = 16;

/** Linie zwischen den Zeilen: Tinte mit 10 % wie im Raster (Blatt G), in Looks ohne Hex-Farbe die Zeilenlinie */
export const LINE = () => (/^#[0-9a-f]{6}$/i.test(color.text.primary) ? withAlpha(color.text.primary, 0.1) : color.line.row);

/** Zeichen „Vorschlag“ aus der Legende von Blatt F und I: Fragezeichen im Kreis, wie im Raster */
function SuggestSign({ hot }: { hot?: boolean }) {
  return (
    <View style={[styles.suggest, hot && { borderColor: color.text.primary, backgroundColor: withAlpha(color.text.primary, 0.08) }]}>
      <Icon name="questionmark" size={8} color={hot ? color.text.primary : color.text.secondary} />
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
  // Erledigt: grün mit Haken, rund wie die Aufgabe, eckig wie das Habit (Maria Arkadieff, 2026-12-30, Fassung 1: „gut“)
  if (sign === 'aufgabeDone' || sign === 'habitDone')
    return (
      <View style={[styles.done, sign === 'habitDone' && styles.doneSquare]}>
        <Icon name="check" size={11} color={color.text.primary} />
      </View>
    );
  return <View style={[styles.square, styles.ring, { borderColor: ink }]} />;
}

/** Zeichen, solange die Knöpfe zum Abhaken offen sind oder die Maus darauf steht: Ring, rund oder eckig wie das Zeichen */
function HotSign({ sign }: { sign: DaySign }) {
  return <View style={[styles.hot, sign === 'habit' && styles.hotSquare]} />;
}

/**
 * Zeichen und Knöpfe zum Abhaken. Maus: Darüberfahren öffnet, Klick aufs Zeichen hakt ab wie bisher. Finger: Tippen aufs
 * Zeichen öffnet und schließt, Tippen daneben schließt. Tastatur: Fokus auf dem Zeichen öffnet, Tab führt zu den
 * Knöpfen, Escape schließt. Die Knöpfe sind dieselben bei jeder Breite (Regel „Bedienung nach Zeigegerät“).
 */
function useTickPop(row: DayRow, onTick: ((row: DayRow) => void) | undefined, menu: ActionItem[], reduce: boolean) {
  const pop = useContext(TickPop);
  const can = !!onTick && !!pop && (!!row.suggestion || tickable(row));
  const open = can && pop!.open === row.key;
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<View>(null);
  const signRef = useRef<View>(null);
  const quiet = useRef(false);
  const [left, setLeft] = useState(0);
  const stop = () => {
    if (later.current) clearTimeout(later.current);
    later.current = null;
  };
  const show = () => {
    stop();
    pop?.show(row.key);
  };
  const hide = (wait = 0) => {
    stop();
    if (!wait) pop?.hide(row.key);
    else later.current = setTimeout(() => pop?.hide(row.key), wait);
  };
  useEffect(() => stop, []);
  const mark = () => pop?.touch();
  // Fokus verlässt Zeichen und Knöpfe: zu
  const blur = (e: unknown) => {
    const next = (e as { nativeEvent?: { relatedTarget?: Node | null } }).nativeEvent?.relatedTarget;
    const inBox = (r: { current: unknown }) => !!next && !!(r.current as { contains?: (n: Node) => boolean } | null)?.contains?.(next);
    if (!inBox(box) && !inBox(signRef)) hide();
  };
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      hide();
      // Zurück aufs Zeichen, ohne dass dessen Fokus die Knöpfe wieder öffnet
      quiet.current = true;
      (signRef.current as unknown as HTMLElement | null)?.focus?.();
      quiet.current = false;
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  // Ein- und Ausblenden: Deckkraft und 4 nach oben, ohne Bewegung bei „Bewegung reduzieren“
  const fade = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (open) setShown(true);
    if (reduce) {
      fade.setValue(open ? 1 : 0);
      if (!open) setShown(false);
      return;
    }
    Animated.timing(fade, {
      toValue: open ? 1 : 0,
      duration: open ? 160 : 120,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
  }, [open, reduce, fade]);
  const want = secondOf(row);
  const second = row.done ? undefined : menu.find((m) => m.id === want);
  const sign = (mouse: boolean, setHover: (on: boolean) => void) => ({
    ref: signRef,
    onLayout: (e: LayoutChangeEvent) => setLeft(e.nativeEvent.layout.x),
    // Maus: Klick hakt ab; Finger: Tippen zeigt die Knöpfe
    onPress: () => (mouse || !can ? onTick?.(row) : open ? hide() : show()),
    onHoverIn: mouse ? () => (setHover(true), can && show()) : undefined,
    onHoverOut: mouse ? () => (setHover(false), can && hide(POP_GRACE)) : undefined,
    onFocus: (e: unknown) => {
      if (can && !quiet.current && (e as { target?: { matches?: (q: string) => boolean } }).target?.matches?.(':focus-visible')) show();
    },
    onBlur: can ? blur : undefined,
    onTouchStart: mark,
    accessibilityRole: mouse || !can ? ('checkbox' as const) : ('button' as const),
    accessibilityState: mouse || !can ? { checked: !!row.done } : { expanded: open },
  });
  const node =
    can && shown ? (
      <Pressable
        ref={box}
        // Nur eine Fläche für Maus und Fokus, kein eigener Halt für Tab: der führt gleich zu den Knöpfen
        tabIndex={-1}
        accessible={false}
        onHoverIn={() => show()}
        onHoverOut={() => hide(POP_GRACE)}
        onBlur={blur}
        onTouchStart={mark}
        pointerEvents={open ? 'box-none' : 'none'}
        style={[styles.pop, { left }]}
      >
        <Animated.View style={[styles.popBox, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [-space[4], 0] }) }] }]}>
          <HandOutline line={pillLine()} width={fields.line} fill={color.bg.screen} />
          <Pill
            label={row.done ? 'Haken zurücknehmen' : 'Heute geschafft'}
            icon={row.done ? undefined : 'check'}
            small
            onPress={() => {
              hide();
              onTick?.(row);
            }}
          />
          {second ? (
            <Pill
              label={SECOND_LABEL[want]}
              small
              onPress={() => {
                hide();
                second.onPress();
              }}
            />
          ) : null}
        </Animated.View>
      </Pressable>
    ) : null;
  return { open, sign, node };
}

const styles = themed(() =>
  StyleSheet.create({
    // Jede Zeile hat in jedem Zustand dieselbe Breite und denselben Innenabstand; Fläche und Trennlinie enden an derselben
    // Kante, es ändert sich nur die Farbe (Maria Arkadieff, 2026-12-30: Längen und Breiten ergeben sich aus dem Layout)
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[12], paddingHorizontal: ROW_INSET },
    way: { flexDirection: 'row', alignItems: 'baseline', paddingTop: space[12], paddingHorizontal: ROW_INSET, marginBottom: -space[4] },
    // „Losfahren“ dünn und in der Farbe der Schrift (Maria Arkadieff, 2026-12-30), Zeichen in derselben Farbe
    wayLabel: { ...text.caption, fontFamily: font.light, flex: 1, marginLeft: space[12] },
    wayHook: { width: 12, height: 8, marginTop: 2, borderTopWidth: 1, borderRightWidth: 1, borderStyle: 'dashed', borderColor: color.text.primary },
    wayText: { color: color.text.primary },
    section: { paddingTop: space[24], paddingBottom: space[8], paddingHorizontal: ROW_INSET, borderBottomWidth: 1, borderBottomColor: LINE() },
    sectionLabel: { ...text.body, color: color.text.primary },
    // Linien so kräftig wie im Raster und in Blatt F (Tinte mit 10 %)
    rowLine: { borderTopWidth: 1, borderTopColor: LINE() },
    dashedLine: { borderStyle: 'dashed', borderTopWidth: 1 },
    // Linie der Frist wie `deadlineLine` im Raster
    fristLine: { borderStyle: 'solid', borderTopWidth: 2 },
    pressed: { opacity: 0.6 },
    // Angehoben (Greifen): Papier mit Schatten wie die angehobene Karte in KiezCoins, so breit wie die geöffnete Zeile
    lifted: {
      backgroundColor: color.paper,
      borderRadius: radius.sm,
      borderTopColor: 'transparent',
      shadowColor: color.shade.black,
      shadowOpacity: 0.18,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    liftedSlot: { zIndex: 2, elevation: 6 },
    popSlot: { zIndex: 3 },
    // Wischen: Die Zeile liegt auf dem Grund der Seite über der Fläche, die sie freigibt
    swiping: { backgroundColor: color.bg.screen },
    swipeClip: { overflow: 'hidden' },
    field: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center', paddingHorizontal: space[16] },
    fieldDone: { backgroundColor: palette.green, alignItems: 'flex-start' },
    fieldBack: { backgroundColor: LINE(), alignItems: 'flex-end' },
    fieldLabel: { ...text.bodyLarge, fontFamily: font.medium, color: color.text.primary },
    // Auf Grün immer dunkel, in jedem Look (das Grün ist überall dasselbe)
    fieldLabelDone: { color: palette.black },
    nowSlot: { zIndex: 1 },
    // „Losfahren“ gehört zum Termin: Ist er geöffnet, liegt die Zeile mit in der hellen Fläche, ohne sich zu überlappen
    wayOpened: { marginBottom: 0 },
    rowAfterWay: { paddingTop: space[8] },
    // Hell hinterlegt wie im Entwurf (Papier mit 60 % auf dem Grund), etwas breiter als die Zeile
    opened: { backgroundColor: withAlpha(color.paper, 0.6) },
    // Ausgewählt: wie markierter Text (Textmarker, `color.selection`), gleich breit wie die geöffnete Zeile
    selected: { backgroundColor: color.selection.fill },
    goneRow: { alignItems: 'center' },
    goneTime: { paddingTop: 0 },
    goneTitle: { color: color.text.secondary },
    timeCol: { width: TIME_COL, paddingTop: 2 },
    pickLead: { flexDirection: 'row', alignItems: 'flex-start' },
    pickLeadStacked: { width: '100%' },
    timeInLead: { width: 'auto', flex: 1 },
    timeStacked: { width: '100%', paddingBottom: space[4], flexDirection: 'row', alignItems: 'baseline', gap: space[4] },
    wrap: { flexWrap: 'wrap' },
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
    // Stift und ••• liegen aneinander wie in `ActionSet`
    moreAfterEdit: { marginLeft: 0 },
    // Im Rand links neben der Liste, auf Höhe der ersten Textzeile
    // Am Anfang der Zeile, in der Spalte des Kästchens oder der Uhrzeit, auf der Mittellinie der ersten Zeile
    // Die ausgewählte Zeile greift 8 nach links aus (`selected`), das Kästchen bleibt an seinem Platz
    dot: { width: SIGN, height: SIGN, borderRadius: SIGN / 2 },
    square: { width: SIGN, height: SIGN, borderRadius: 2 },
    done: { width: DONE, height: DONE, borderRadius: DONE / 2, backgroundColor: palette.green, alignItems: 'center', justifyContent: 'center' },
    doneSquare: { borderRadius: 3 },
    hot: { width: DONE, height: DONE, borderRadius: DONE / 2, borderWidth: 1.5, borderColor: color.text.primary, backgroundColor: withAlpha(color.text.primary, 0.08) },
    hotSquare: { borderRadius: 3 },
    // Kasten der Knöpfe unter der Zeile, über den folgenden (echte Überlagerung wie ein Menü, deshalb absolut)
    pop: { position: 'absolute', top: '100%', zIndex: 1 },
    popBox: { flexDirection: 'row', gap: space[8], padding: space[8], borderRadius: radius.full, backgroundColor: color.bg.screen },
    ring: { borderWidth: 1.5 },
    // Macht beim Ziehen Platz: blass wie Vergangenes, bleibt aber lesbar
    yielding: { opacity: 0.35 },
    suggest: { width: SIGN + 4, height: SIGN + 4, borderRadius: (SIGN + 4) / 2, borderWidth: 1, borderColor: color.text.secondary, alignItems: 'center', justifyContent: 'center' },
    dashed: { borderStyle: 'dashed' },
    now: { flexDirection: 'row', alignItems: 'center', height: 16, marginVertical: -8, paddingHorizontal: ROW_INSET, zIndex: 1 },
    // Die Jetzt-Linie liegt auf der Trennlinie darunter (marginVertical -8): Die Uhrzeit deckt sie mit dem Grund ab,
    // sonst lief die graue Linie durch „00:11“ (Prüfung 2026-12-30). Abstand als Polster, damit auch die Lücke deckt
    nowTime: { paddingRight: space[8], backgroundColor: color.bg.screen },
    nowLine: { flex: 1, height: 2, backgroundColor: color.text.primary },
  }),
);
