// Rückblick auf einen vergangenen Tag (Daria, 2026-11-29: „Wieso sehe ich vergangene Tage nicht?“). Reine Logik ohne
// Speicher und Netz, die Zeilen kommen aus `loadPastDay` in reminders.ts. Getestet in tests/pastDay.test.ts.
import { isoWeekday, kindOf, localDate } from './reminderDates';
import type { ReminderEnd } from './reminders';

/**
 * Was aus einem Eintrag an dem Tag wurde. Dieselben Wörter wie im Kalender: geschafft, ausgefallen, ausgesetzt,
 * aufgegeben, abgebrochen, abgesagt. „Ausgelassen“ heißt ein vorgemerkter Termin (nicht Pflicht), der nicht abgehakt
 * wurde: Er ist nichts, was ausgefallen wäre. Ein Termin (Pflicht) ohne Haken ist „offen“, bis Du dem Kater sagst, was
 * daraus wurde; „Hat nicht geklappt“ heißt danach „nicht geklappt“ (Daria, 2026-11-30: Termine nie als ausgefallen).
 */
export type PastState = 'done' | 'missed' | 'open' | 'passed' | 'skipped' | 'notAttended' | 'givenUp' | 'cancelled' | 'calledOff';

export type PastEntry = {
  id: string;
  want: string;
  /** Geplante Uhrzeit „HH:MM“, bei „bis“ mit `until` */
  time?: string;
  until?: boolean;
  state: PastState;
  /** Geschafft: Uhrzeit „HH:MM“ der ersten Erledigung an dem Tag, `times` wie oft */
  doneAt?: string;
  times?: number;
};

export type PastRow = {
  id: string;
  want: string;
  weekdays: number[] | null;
  created_at: string;
  archived_at: string | null;
  on_date?: string | null;
  at_time?: string | null;
  until_time?: string | null;
  required?: boolean | null;
  ended_as?: ReminderEnd | null;
};

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Was am Tag `day` anstand und was daraus wurde. Die Regeln folgen dem Kalender (`loadRoutineDays`):
 * - Erledigt an dem Tag zählt als geschafft, auch wenn die Erinnerung später beendet oder gelöscht wurde.
 * - Aufgegeben, abgebrochen und abgesagt zählen an dem Tag, an dem es passiert ist.
 * - Ausgesetzt zählt weder als geschafft noch als ausgefallen.
 * - Ausgefallen: ein fester Wochentag, an dem die Erinnerung schon bestand und noch nicht beendet war. Dazu kommt eine
 *   einmalige Pflicht für diesen Tag, die weder abgehakt noch beendet wurde.
 * - „x-mal pro Woche“ hat keinen festen Tag: Sie steht nur da, wenn an dem Tag etwas passiert ist.
 * Sortiert nach geplanter Uhrzeit, ohne Uhrzeit danach in der Reihenfolge der Zustände.
 */
export function pastDayEntries(day: string, rows: PastRow[], doneAt: { reminder_id: string; done_at: string }[], skipped: { reminder_id: string; day: string }[]): PastEntry[] {
  const weekday = isoWeekday(dateOf(day));
  const doneOf = new Map<string, Date[]>();
  for (const d of doneAt) {
    const at = new Date(d.done_at);
    if (localDate(at) !== day) continue;
    doneOf.set(d.reminder_id, [...(doneOf.get(d.reminder_id) ?? []), at]);
  }
  const skippedOn = new Set(skipped.filter((s) => s.day === day).map((s) => s.reminder_id));
  const out: PastEntry[] = [];
  for (const r of rows) {
    // Uhrzeit nur, wenn der Eintrag an diesem Tag geplant war. Ein Termin für den 25., am 18. abgesagt, steht am 18.
    // ohne Uhrzeit, sonst sähe er aus wie ein Termin am 18. um diese Zeit.
    const planned = r.on_date ? r.on_date === day : !!r.weekdays?.includes(weekday);
    const time = (planned && (r.at_time ?? r.until_time)?.slice(0, 5)) || undefined;
    const base = { id: r.id, want: r.want, time, until: time && !r.at_time ? true : undefined };
    const done = doneOf.get(r.id);
    if (done?.length) {
      done.sort((a, b) => a.getTime() - b.getTime());
      out.push({ ...base, state: 'done', doneAt: hhmm(done[0]), times: done.length });
      continue;
    }
    if (r.ended_as === 'deleted') continue;
    const endedOn = r.archived_at ? localDate(new Date(r.archived_at)) : undefined;
    if (endedOn === day && r.ended_as === 'not_attended') {
      out.push({ ...base, state: 'notAttended' });
      continue;
    }
    if (endedOn === day && r.ended_as && r.ended_as !== 'rested') {
      const termin = kindOf({ onDate: r.on_date ?? undefined, atTime: r.at_time ?? undefined, untilTime: r.until_time ?? undefined }) === 'termin';
      out.push({ ...base, state: r.ended_as === 'given_up' ? 'givenUp' : termin ? 'calledOff' : 'cancelled' });
      continue;
    }
    // Beendet an diesem Tag oder davor: steht danach nicht mehr an
    if (endedOn && endedOn <= day) continue;
    if (localDate(new Date(r.created_at)) > day) continue;
    if (skippedOn.has(r.id)) {
      out.push({ ...base, state: 'skipped' });
      continue;
    }
    if (r.weekdays?.length) {
      if (r.weekdays.includes(weekday)) out.push({ ...base, state: 'missed' });
      continue;
    }
    if (r.on_date !== day) continue;
    const termin = kindOf({ onDate: r.on_date, atTime: r.at_time ?? undefined, untilTime: r.until_time ?? undefined }) === 'termin';
    out.push({ ...base, state: r.required === false ? 'passed' : termin ? 'open' : 'missed' });
  }
  const order: PastState[] = ['done', 'missed', 'open', 'passed', 'skipped', 'notAttended', 'givenUp', 'cancelled', 'calledOff'];
  return out.sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time) || a.want.localeCompare(b.want);
    if (a.time || b.time) return a.time ? -1 : 1;
    return order.indexOf(a.state) - order.indexOf(b.state) || a.want.localeCompare(b.want);
  });
}
