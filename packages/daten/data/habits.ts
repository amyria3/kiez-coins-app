// Habits und Stats im Kalender (Blatt H, Maria 2026-12-28): Habits zum Abhaken, Stats nur zum Ansehen (Maria, 16:26:
// „Diese Ansicht hätte ich gern nur für Statistik... nicht fürs abhaken“). Habit heißt: wiederkehrend, an festen Tagen
// oder x-mal pro Woche, wie in `dayRows`. Die Rechnung ist ohne Netz testbar (tests/habits.test.ts).
import { breakOn, type HabitBreak } from './breaks';
import { addDays, goalOf, isoWeekday, localDate, pausedToday } from './reminderDates';
import type { Reminder } from './reminders';

export const isHabit = (r: Reminder) => !r.onDate && (!!r.weekdays?.length || !!r.perWeek);

/** Ein Feld der Reihe: geschafft grün, verpasst rot, Pause grau, frei leer, heute noch offen mit Rahmen */
export type HabitCell = 'done' | 'missed' | 'pause' | 'free' | 'open';

/**
 * Je Habit die Tage, an denen es geschafft bzw. ausgesetzt war (`loadHabitDays` in habitDays.ts), dazu krank, Reise und
 * Besuch für alle Habits (`breaks`, fehlt bei alten Aufrufern)
 */
export type HabitDays = { done: Map<string, Set<string>>; skipped: Map<string, Set<string>>; breaks?: HabitBreak[] };

/** Die letzten `count` Tage bis heute, ältester zuerst */
export function lastDays(now: Date, count = 7): string[] {
  return Array.from({ length: count }, (_, i) => localDate(addDays(i - count + 1, now)));
}

/**
 * Reihe eines Habits über `days`. An festen Tagen: nicht geschafft heißt verpasst, sobald der Tag vorbei ist. Bei
 * x-mal pro Woche gibt es keinen festen Tag, ein leeres Feld ist frei. Vor dem Anlegen ist alles frei.
 */
export function habitRow(r: Reminder, days: string[], data: HabitDays, now: Date): HabitCell[] {
  const today = localDate(now);
  const created = r.createdAt ? localDate(new Date(r.createdAt)) : '';
  const done = data.done.get(r.id) ?? new Set<string>();
  const skipped = data.skipped.get(r.id) ?? new Set<string>();
  return days.map((day) => {
    if (done.has(day) || (day === today && r.doneToday)) return 'done';
    if (skipped.has(day) || (day === today && pausedToday(r))) return 'pause';
    const [y, m, d] = day.split('-').map(Number);
    const planned = r.weekdays?.length ? r.weekdays.includes(isoWeekday(new Date(y, m - 1, d))) : false;
    // Krank, Reise, Besuch: grau an den eigenen Tagen, bei x-mal pro Woche an jedem Tag (ab dem Anlegen, bis heute)
    if (day >= created && day <= today && (planned || !!r.perWeek) && breakOn(data.breaks ?? [], day)) return 'pause';
    // Vor dem Anlegen und in der Zukunft ist nichts verpasst (Stats Monat zeigt den ganzen Monat)
    if (day < created || day > today) return 'free';
    if (day === today) return planned || (!!r.perWeek && r.doneThisWeek < goalOf(r)) ? 'open' : 'free';
    return planned ? 'missed' : 'free';
  });
}

/** „4 von 6“: an festen Tagen geschafft von geplant (bis gestern, heute nur wenn schon geschafft), bei x-mal pro Woche geschafft in den gezeigten Tagen von Ziel */
export function habitCount(r: Reminder, row: HabitCell[]): { done: number; of: number } {
  // x-mal pro Woche: zählt dieselben Tage wie die Felder daneben (Blatt H: zwei grüne Felder, „2 von 3“)
  if (r.perWeek) return { done: row.filter((c) => c === 'done').length, of: goalOf(r) };
  // Heute noch offen zählt nicht mit (Blatt H: „4 von 6“ bei offenem Montag); geschafft zählt sofort
  return { done: row.filter((c) => c === 'done').length, of: row.filter((c) => c === 'done' || c === 'missed').length };
}

/**
 * Abhaken (Blatt H): „Heute“ die festen Tage von heute, „Diese Woche noch“ x-mal pro Woche mit offenem Ziel. Ein Habit
 * mit Pause heute (krank, Pausentag) bleibt blass stehen, damit sich die Pause dort zurücknehmen lässt. Reihenfolge nach
 * Uhrzeit, Geschafftes rückt nicht nach unten.
 */
export function habitsToTick(list: Reminder[], now: Date): { today: Reminder[]; week: Reminder[] } {
  const weekday = isoWeekday(now);
  const habits = list.filter(isHabit);
  const today = habits.filter((r) => r.weekdays?.includes(weekday));
  const week = habits.filter((r) => !r.weekdays?.length && r.perWeek && (r.doneToday || pausedToday(r) || r.doneThisWeek < goalOf(r)) && !r.postponedToday);
  // Nach Uhrzeit wie der Tag; geschaffte und pausierte bleiben an ihrer Stelle (Blatt H: Yoga 08:00 steht geschafft oben)
  const byTime = (a: Reminder, b: Reminder) => (a.atTime ?? '99').localeCompare(b.atTime ?? '99');
  return { today: today.sort(byTime), week: week.sort(byTime) };
}
