// Welche eigenen Einträge der Kalender zeigt (Blatt F „Deine Kalender“, Maria Arkadieff, 2026-12-28): Meine Termine,
// Aufgaben und Gemerktes je mit Schalter, auf dem Gerät gemerkt (`shownCalendars.ts`). Verbundene und gemeinsame
// Kalender haben ihren Schalter schon im Konto (`routine_calendars.shown`, `group_calendar_prefs.shown`), den teilen
// beide Apps. Ohne Speicher, Netz und Texte (tests/calendarSources.test.ts).
import { kindOf } from './reminderDates';
import type { Reminder } from './reminders';

export type OwnSource = 'termine' | 'aufgaben' | 'gemerkt';

/** Lässt weg, was ausgeschaltet ist. Habits und Aufgaben ohne Tag zählen zu den Aufgaben (Zeichen ○ und □). */
export function onlyShown<T extends { list: Reminder[]; saved: unknown[] }>(data: T, hidden: ReadonlySet<string>): T {
  if (!hidden.size) return data;
  return {
    ...data,
    list: data.list.filter((r) => !hidden.has(kindOf(r) === 'termin' ? 'termine' : 'aufgaben')),
    saved: hidden.has('gemerkt') ? [] : data.saved,
  };
}
