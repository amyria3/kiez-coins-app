import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { goalOf, isoWeekday, isRelaxed, isUndated, localDate } from '@kiezcoins/daten/data/reminderDates';

/**
 * Welcher Laut zur Erinnerung des Katers gehört (Daria, 2026-11-30): leise, wenn er erinnert, tief, wenn er drängelt.
 * Drängeln heißt dieselben Fälle wie in `katerLine` (data/katerRoutine.ts): ein Pflichttermin heute, der noch offen ist,
 * und eine Wochenroutine ohne Strich, bei der es knapp wird.
 */
export type KaterTone = 'erinnerung' | 'aerger';

export function katerTone(r: Reminder, now = new Date()): KaterTone {
  if (isUndated(r)) return 'erinnerung';
  if (r.onDate) return !r.doneThisWeek && r.required !== false && r.onDate === localDate(now) ? 'aerger' : 'erinnerung';
  if (r.skippedToday || r.postponedToday || r.weekdays || goalOf(r) === 0) return 'erinnerung';
  if (r.doneThisWeek > 0 || r.preferredDay === isoWeekday(now) || isRelaxed(r, now)) return 'erinnerung';
  return 'aerger';
}
