// Raster für 3 Tage und Woche (Blatt F, Maria 2026-12-28): Stunden untereinander, je Tag eine Spalte. Die Einträge
// kommen aus `dayRows`, damit alle Ansichten dasselbe zeigen. Ohne Speicher, Netz und Texte (tests/gridDays.test.ts).
import { dayRows, type DayPlan, type DayRow, type DayTimes } from './dayRows';
import type { CalendarEvent } from './calendar';
import type { BusySlot, GroupEntry } from './groupEntryDates';
import { localDate } from './reminderDates';
import type { Reminder } from './reminders';
import type { SavedShowcaseEvent } from './savedEvents';

/** Ohne Ende gilt ein Eintrag eine Stunde, wie in KiezCoins (`groupEndOf`, Routine) */
const DEFAULT_MINUTES = 60;
/** Platz der Beschriftung unter einer Frist („bis 18:00 Steuer abgeben“), frei vom Einschieben */
const DEADLINE_LABEL_MINUTES = 30;
/** Neben einem Kasten steht die Frist wie ein Kasten: Uhrzeit und zwei Zeilen Titel brauchen eine Stunde */
const DEADLINE_MINUTES = 60;
/** Höchstens drei Vorschläge je Tag, je eine Stunde wie in Blatt F (Maria, 2026-12-29: „wie in den Mockups“) */
const SUGGEST_MAX = 3;
const SUGGEST_MINUTES = 60;
/** Tageszeiten für „Passt am besten“ (Blatt I), Minuten seit Mitternacht */
const DAYTIME_WINDOW = { morning: [8 * 60, 12 * 60], midday: [12 * 60, 15 * 60], evening: [17 * 60, 21 * 60] } as const;
/** Raster mindestens von 8 bis 20 Uhr, länger, wenn etwas früher oder später liegt */
const FIRST_HOUR = 8;
const LAST_HOUR = 20;
/** Eingeschoben wird nicht vor 9 Uhr und nicht nach 21 Uhr (Übergang, bis „Einschieben bis“ entschieden ist) */
const INSERT_FROM = 9 * 60;
const INSERT_UNTIL = 21 * 60;

export type GridItem = {
  row: DayRow;
  /** Minuten seit Mitternacht */
  start: number;
  end: number;
  /** Spur bei Überschneidung, 0 links */
  lane: number;
  lanes: number;
};

export type GridDay = {
  day: string;
  /** Kästen im Raster */
  items: GridItem[];
  /**
   * Fristen („bis 18:00“): Linie mit Beschriftung darunter. Trifft eine Frist auf einen Kasten, stehen beide
   * nebeneinander in eigenen Spuren (Daria, 2026-12-29: „flex nutzen damit beides Platz hat“), sonst über die Spalte.
   */
  deadlines: { row: DayRow; at: number; lane: number; lanes: number }[];
  /** Wann andere aus gemeinsamen Kalendern keine Zeit haben (Blatt F: blasse Fläche „Tom hat keine Zeit“) */
  busy: { name: string; title?: string; start: number; end: number }[];
  /** Ganztägiges über dem Raster */
  allDay: DayRow[];
  /** Aufgaben ohne Uhrzeit, die nicht als Vorschlag im Raster stehen („+7 ohne Uhrzeit“ über dem Tag) */
  more: number;
  /** Nichts an diesem Tag: Die Spalte schrumpft (Maria, 2026-12-28: „Leere Tage schrumpfen“) */
  empty: boolean;
};

export type Grid = { days: GridDay[]; firstHour: number; lastHour: number; nowAt: { day: string; minute: number } | null };

const minutesOf = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** `count` Tage ab `from` (YYYY-MM-DD) */
export function daysFrom(from: string, count: number): string[] {
  const [y, m, d] = from.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => localDate(new Date(y, m - 1, d + i)));
}

export function gridOf(
  days: string[],
  now: Date,
  data: { list: Reminder[]; events: CalendarEvent[]; saved?: SavedShowcaseEvent[]; group?: GroupEntry[]; busy?: BusySlot[]; me?: string | null; times?: DayTimes },
  /** Passende Zeiten (Blatt I): heute dieselben Vorschläge wie im Tag, Eingeschobenes als normaler Eintrag */
  plan?: DayPlan,
): Grid {
  const today = localDate(now);
  const nowMinute = now.getHours() * 60 + now.getMinutes();
  let firstHour = FIRST_HOUR;
  let lastHour = LAST_HOUR;
  const columns = days.map((day): GridDay => {
    const planned = plan && day === today;
    const { rows } = dayRows(day, now, { ...data, plan: planned ? plan : undefined });
    const allDay = rows.filter((r) => r.allDay);
    const marks = rows.filter((r) => r.until && r.time).map((row) => ({ row, at: minutesOf(row.time as string) }));
    const boxes: { row: DayRow; start: number; end: number }[] = rows
      .filter((r) => r.time && !r.until && !r.allDay)
      .map((row) => {
        const start = minutesOf(row.time as string);
        const end = row.suggestion ? start + row.suggestion.length : row.endTime ? Math.max(minutesOf(row.endTime), start + 15) : start + DEFAULT_MINUTES;
        // Im Raster heißt `inserted` gestrichelt mit „?“: der Vorschlag. Eingeschoben steht wie ein Eintrag (Blatt I).
        return { row: planned ? { ...row, inserted: row.suggestion ? true : undefined } : row, start, end };
      });
    // Ohne Uhrzeit (auch Überfälliges): in die erste freie halbe Stunde, heute erst nach jetzt
    const untimed = rows.filter((r) => !r.time && !r.allDay);
    // Heute mit passenden Zeiten hat der Tag schon entschieden: Was dort keinen Vorschlag hat, bekommt hier auch keinen
    const toPlace = planned ? untimed.filter((r) => !r.unplanned) : untimed;
    // Die Beschriftung einer Frist („bis 18:00 Steuer abgeben“) steht unter ihrer Linie und braucht eine halbe Stunde:
    // Dort wird nichts eingeschoben, sonst lagen Frist und Aufgabe übereinander (Prüfung 2026-12-29)
    const labels = marks.map((d) => ({ start: d.at, end: d.at + DEADLINE_LABEL_MINUTES }));
    for (const row of toPlace.slice(0, SUGGEST_MAX)) {
      const from = Math.max(INSERT_FROM, day === today ? Math.ceil(nowMinute / 15) * 15 : 0);
      // So lang wie geschätzt (Blatt I), sonst eine Stunde; zuerst in einer passenden Tageszeit, sonst irgendwo
      const length = row.minutes ?? SUGGEST_MINUTES;
      const taken = [...boxes, ...labels];
      const preferred = (row.daytimes ?? [])
        .map((d) => freeSlot(taken, Math.max(from, DAYTIME_WINDOW[d][0]), length, DAYTIME_WINDOW[d][1]))
        .find((s) => s !== null);
      const start = preferred ?? freeSlot(taken, from, length) ?? Math.min(from, INSERT_UNTIL - length);
      boxes.push({ row: { ...row, inserted: !row.past || undefined }, start, end: start + length });
    }
    const more = Math.max(0, untimed.length - Math.min(toPlace.length, SUGGEST_MAX));
    const busy = (data.busy ?? [])
      .filter((b) => b.day === day)
      .map((b) => ({ name: b.name, title: b.title, start: minutesOf(b.starts), end: Math.max(minutesOf(b.ends), minutesOf(b.starts) + 15) }));
    for (const b of busy) {
      firstHour = Math.min(firstHour, Math.floor(b.start / 60));
      lastHour = Math.max(lastHour, Math.ceil(b.end / 60));
    }
    for (const b of boxes) {
      firstHour = Math.min(firstHour, Math.floor(b.start / 60));
      lastHour = Math.max(lastHour, Math.ceil(b.end / 60));
    }
    for (const d of marks) {
      firstHour = Math.min(firstHour, Math.floor(d.at / 60));
      lastHour = Math.max(lastHour, Math.ceil(d.at / 60) + (d.at % 60 === 0 ? 1 : 0));
    }
    // Fristen teilen die Spuren mit den Kästen: Ihre Beschriftung braucht eine halbe Stunde unter der Linie
    const laid = lanesOf([...boxes, ...marks.map((d) => ({ row: d.row, start: d.at, end: d.at + DEADLINE_MINUTES, mark: true }))]);
    const items = laid.filter((x) => !x.mark).map(({ mark: _, ...x }) => x);
    const deadlines = laid.filter((x) => x.mark).map((x) => ({ row: x.row, at: x.start, lane: x.lane, lanes: x.lanes }));
    return { day, items, deadlines, busy, allDay, more, empty: rows.length === 0 && !busy.length };
  });
  const nowAt = days.includes(today) ? { day: today, minute: nowMinute } : null;
  // Die Jetzt-Linie liegt immer im Raster: Abends nach 20 Uhr (oder vor 8) reicht es bis zur laufenden Stunde
  // (Prüfung 2026-12-30: die Linie stand sonst unter dem Raster)
  if (nowAt) {
    firstHour = Math.min(firstHour, Math.floor(nowMinute / 60));
    lastHour = Math.max(lastHour, Math.floor(nowMinute / 60) + 1);
  }
  return { days: columns, firstHour, lastHour: Math.min(24, lastHour), nowAt };
}

/** Erste Lücke von `length` Minuten ab `from` bis `until`, in Viertelstunden; `null`, wenn keine passt */
function freeSlot(boxes: { start: number; end: number }[], from: number, length: number, until = INSERT_UNTIL): number | null {
  for (let start = from; start + length <= until; start += 15) {
    if (!boxes.some((b) => b.start < start + length && start < b.end)) return start;
  }
  return null;
}

/** Überschneidungen nebeneinander: Gruppen, die sich berühren, teilen die Breite */
type Laid = GridItem & { mark?: boolean };
function lanesOf(boxes: { row: DayRow; start: number; end: number; mark?: boolean }[]): Laid[] {
  // Zur selben Zeit steht die Frist links: Sie ist ein Zeitpunkt, der Kasten daneben beginnt dort
  const sorted = [...boxes].sort((a, b) => a.start - b.start || Number(!!b.mark) - Number(!!a.mark) || b.end - a.end);
  const out: Laid[] = [];
  let cluster: Laid[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) c.lanes = lanes;
    out.push(...cluster);
    cluster = [];
  };
  for (const b of sorted) {
    if (cluster.length && b.start >= clusterEnd) flush();
    const taken = new Set(cluster.filter((c) => c.end > b.start).map((c) => c.lane));
    let lane = 0;
    while (taken.has(lane)) lane += 1;
    cluster.push({ ...b, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, b.end);
  }
  if (cluster.length) flush();
  return out;
}
