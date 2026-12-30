// Vorschlag für die nächsten freien Tage (Maria Arkadieff, 2026-12-30, Mockup „Ok!“): Was heute unter „Ohne Uhrzeit“
// steht, weil bis zum Feierabend nichts mehr frei ist, bekommt den ersten freien Platz an einem der nächsten Tage,
// statt „kein Vorschlag“. Nur ein Hinweis: Eingeplant wird nichts von selbst. Ohne Speicher, Netz und Texte
// (tests/laterSuggest.test.ts).
import { dayRows, type DayRow, type DayTimes, DAY_TIMES } from './dayRows';
import { localDate } from './reminderDates';
import { busyOf, minutesOf, suggestTimes } from './suggestTimes';

/** So viele Tage nach heute wird gesucht */
export const LATER_DAYS = 7;

type Shown = Parameters<typeof dayRows>[2];

/**
 * Setzt `later` an Zeilen ohne Vorschlag von heute. Habits nicht: Sie stehen an ihren eigenen Tagen wieder da.
 * Gesucht wird Tag für Tag zwischen Tagesbeginn und Feierabend, in der Reihenfolge der Zeilen; was einen Platz bekommt,
 * belegt ihn für die nächste.
 */
export function laterSuggestions(rows: DayRow[], now: Date, shown: Shown, times: DayTimes = DAY_TIMES, days = LATER_DAYS): void {
  let open = rows.filter((r) => r.unplanned && r.source === 'reminder' && r.sign !== 'habit' && r.sign !== 'habitDone' && !r.past);
  for (let i = 1; i <= days && open.length; i++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const day = localDate(date);
    const view = dayRows(day, now, { ...shown, plan: undefined });
    const found = suggestTimes(
      open.map((r) => ({ key: r.key, id: r.id, minutes: r.minutes, daytimes: r.daytimes })),
      { day: date, from: minutesOf(times.start), end: minutesOf(times.end), busy: busyOf(view.rows) },
      date,
    );
    for (const r of open) {
      const s = found.get(r.key);
      if (s) r.later = { day, start: s.start, length: s.length };
    }
    open = open.filter((r) => !r.later);
  }
}
