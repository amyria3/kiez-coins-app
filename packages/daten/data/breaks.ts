// Krank, Reise, Besuch (Maria Arkadieff, 2026-12-29, 11:00–11:05: „Neben "Ich bin heute krank" Option: "ich bin auf
// Reise"“, „in der Statistik muss das getrennt gezählt werden“, „Ich habe Besuch und andere wichtige Pläne“). Eine
// solche Pause gilt für alle Habits auf einmal (Entscheidung Koordinator, 2026-12-29), hat ein Enddatum, zählt nicht als
// verpasst und verbraucht keinen Pausentag. Nur die Person selbst liest sie (Tabelle `habit_breaks`, Migration
// 20261229002000). Die Rechnung ist ohne Netz testbar (tests/breaks.test.ts).
import { addDays, isoWeekday, localDate } from './reminderDates';

export const BREAK_REASONS = ['sick', 'travel', 'plans'] as const;
export type BreakReason = (typeof BREAK_REASONS)[number];
/** Von `from` bis `until`, beide eingeschlossen (`YYYY-MM-DD`) */
export type HabitBreak = { id: string; reason: BreakReason; from: string; until: string };

const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** Grund der Pause an diesem Tag; liegen zwei übereinander, gilt die zuletzt begonnene */
export function breakOn(breaks: HabitBreak[], day: string): BreakReason | undefined {
  let hit: HabitBreak | undefined;
  for (const b of breaks) if (b.from <= day && day <= b.until && (!hit || b.from >= hit.from)) hit = b;
  return hit?.reason;
}

/** Tage der Woche ab `monday` mit Pause; bei festen Tagen nur die Tage des Habits */
export function breakDaysInWeek(breaks: HabitBreak[], monday: Date, weekdays?: number[]): number {
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(i, monday);
    if (weekdays?.length && !weekdays.includes(isoWeekday(day))) continue;
    if (breakOn(breaks, localDate(day))) n++;
  }
  return n;
}

/** Stats: Tage je Grund in `days`, bis heute; jeder Tag zählt einmal */
export function breakCounts(breaks: HabitBreak[], days: string[], today: string): Record<BreakReason, number> {
  const counts: Record<BreakReason, number> = { sick: 0, travel: 0, plans: 0 };
  for (const day of days) {
    if (day > today) break;
    const reason = breakOn(breaks, day);
    if (reason) counts[reason]++;
  }
  return counts;
}

/**
 * Pause ab heute beenden: Hat sie heute oder später begonnen, fällt sie ganz weg (`null`), sonst endet sie gestern.
 * Vergangene Tage bleiben, damit Serien und Stats nicht nachträglich kippen.
 */
export function endedBreak(b: HabitBreak, today: string): HabitBreak | null {
  if (b.from >= today) return null;
  return { ...b, until: localDate(addDays(-1, dateOf(today))) };
}
