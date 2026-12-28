import { getLanguage, localeTag } from '@kiezcoins/sprache/texts';

export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * Kurzer Tagesname, 1 = Montag … 7 = Sonntag. Deutsch aus WEEKDAYS, andere Sprachen vom System (Intl).
 * Die Kürzel taugen nicht als Übersetzungsschlüssel: „So“ und „Sa“ sind auch normale Wörter und kamen
 * als „So“, „Comme ça“ oder „Итак“ zurück (Daria, 2026-11-11).
 */
export function weekdayShort(day: number): string {
  if (getLanguage() === 'de') return WEEKDAYS[day - 1];
  try {
    // 2024-01-01 war ein Montag
    return new Intl.DateTimeFormat(localeTag(), { weekday: 'short' }).format(new Date(2024, 0, day));
  } catch {
    return WEEKDAYS[day - 1];
  }
}
