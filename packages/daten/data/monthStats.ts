// Stats · Monat in Zahlen (Blatt H, 2026-12-28): drei Zahlen oben, darunter je Habit ein Balken, Grün geschafft, Rot
// verpasst, Grau Pause. Nur Ansehen, wie die Woche. Die Rechnung ist ohne Netz testbar (tests/monthStats.test.ts).
import { habitRow, type HabitDays } from './habits';
import { isoWeekday, localDate } from './reminderDates';
import type { Reminder } from './reminders';

/** Alle Tage des Monats, `offset` Monate vor (negativ) oder nach dem Monat von `now` */
export function monthDays(now: Date, offset = 0): string[] {
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => localDate(new Date(first.getFullYear(), first.getMonth(), i + 1)));
}

/** Ein Balken: `of` ist die ganze Länge (geplant im Monat), davon geschafft, verpasst und Pause */
export type MonthBar = { done: number; missed: number; pause: number; of: number };

/**
 * Feste Tage: geplant sind die Wochentage des Habits im Monat ab dem Anlegen, verpasst wie in der Woche.
 * x-mal pro Woche: das Ziel anteilig für die Tage ab dem Anlegen; verpasst ist, was in einer schon vergangenen Woche
 * fehlte (anteilig, wenn die Woche über den Monatsrand geht). Eine Pause verkürzt das Ziel ihrer Woche.
 */
export function monthBar(r: Reminder, days: string[], data: HabitDays, now: Date): MonthBar {
  const row = habitRow(r, days, data, now);
  const count = (c: string) => row.filter((x) => x === c).length;
  const done = count('done');
  const pause = count('pause');
  const created = r.createdAt ? localDate(new Date(r.createdAt)) : '';
  const live = days.filter((d) => d >= created);
  if (!r.perWeek) {
    const planned = live.filter((d) => r.weekdays?.includes(weekdayOf(d))).length;
    return { done, missed: count('missed'), pause, of: Math.max(planned, done + count('missed') + pause) };
  }
  const goal = r.perWeek;
  const today = localDate(now);
  // Wochen (Mo bis So) im Monat, nur Tage ab dem Anlegen
  const weeks = new Map<string, string[]>();
  for (const d of live) {
    const key = mondayOf(d);
    weeks.set(key, [...(weeks.get(key) ?? []), d]);
  }
  let missed = 0;
  for (const [monday, part] of weeks) {
    const sunday = localDate(addTo(monday, 6));
    if (sunday >= today) continue;
    const want = Math.round((goal * part.length) / 7);
    const got = part.filter((d) => row[days.indexOf(d)] === 'done' || row[days.indexOf(d)] === 'pause').length;
    missed += Math.max(0, want - got);
  }
  const of = Math.round((goal * live.length) / 7);
  return { done, missed, pause, of: Math.max(of, done + missed + pause) };
}

/** Anteil geschafft in Prozent, gezählt von geschafft und verpasst (Pausen zählen nicht); ohne beides `null` */
export function monthShare(bars: MonthBar[]): number | null {
  const done = bars.reduce((n, b) => n + b.done, 0);
  const rated = done + bars.reduce((n, b) => n + b.missed, 0);
  return rated ? Math.round((done / rated) * 100) : null;
}

const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const weekdayOf = (day: string) => isoWeekday(dateOf(day));
const addTo = (day: string, n: number) => {
  const d = dateOf(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
};
const mondayOf = (day: string) => localDate(addTo(day, 1 - weekdayOf(day)));
