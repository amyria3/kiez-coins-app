import { t } from '@kiezcoins/sprache/texts';
import { capitalize, dueToday, goalOf, isOverdue, isoWeekday, isRelaxed, isUndated, localDate, type Reminder } from '@kiezcoins/daten/data/reminders';
import { dayName, goalText, weekdayLong, whenText } from '@kiezcoins/daten/data/reminderText';

// Zeitangaben stehen im gemeinsamen Paket, damit der Kalender dieselben Wörter nutzt
export { dayName, goalText, weekdayLong, whenText };

/**
 * Was der Kater zu einer Erinnerung sagt (Daria, 2026-11-10): lustig wie bei Duolingo, nicht zu sachlich.
 * Der Titel steht nach „Ich will …“, daher passt er in „Du wolltest {want}“ in jeder Form.
 * Vorschläge von Claude, Daria ersetzt sie gern durch eigene.
 */
/** Heute ist nichts mehr zu tun (Daria, 2026-11-15, statt „Heute hast Du frei von …“, das irritierte) */
export const allDoneLine = () => t('Du hast alles erledigt, was Du Dir vorgenommen hast.');

export function katerLine(r: Reminder, now = new Date()): string {
  const want = r.want;
  const goal = goalOf(r);
  const done = r.doneThisWeek;
  if (r.onDate) {
    if (done) return t('Erledigt: {want}. Ich hab es mir aufgeschrieben, mit Sternchen.', { want });
    // Am Satzanfang groß: „Bis Sa, 22.11. willst Du …“
    const when = capitalize(whenText(r, now));
    // Überfällig (Maria, 2026-12-22): liegen geblieben, nicht verschwunden
    if (isOverdue(r, now)) return t('{when} wolltest Du {want}. Das ist liegen geblieben, ich hab es Dir aufgehoben.', { when, want });
    const today = r.onDate === localDate(now);
    // Pflicht: Der Kater bleibt dran. Optional: Er stupst nur an (Daria, 2026-11-10).
    if (r.required === false)
      return today
        ? t('{when} könntest Du {want}. Kein Muss, nur ein Schnurren in Deine Richtung.', { when, want })
        : t('{when} könntest Du {want}. Wenn nicht, verrate ich es niemandem.', { when, want });
    return today
      ? t('Miau! {when} wolltest Du {want}. Das ist Pflicht, ich sitze hier und schaue auf die Uhr.', { when, want })
      : t('{when} willst Du {want}. Pflichttermin, ich stell schon mal den Wecker.', { when, want });
  }
  // Ohne Datum (Daria, 2026-11-30): kein Termin, also kein Druck
  if (isUndated(r))
    return done
      ? t('Erledigt: {want}. Ich hab es mir aufgeschrieben, mit Sternchen.', { want })
      : t('Irgendwann willst Du {want}. Kein Termin, kein Druck. Ich behalte es trotzdem im Auge.', { want });
  // Ausgesetzt (Daria, 2026-11-27): kein Vorwurf, der Kater nimmt es locker
  if (r.skippedToday) return t('Heute ausgesetzt: {want}. Ich halte Dir den Platz warm.', { want });
  // Auf morgen geschoben (Daria, 2026-11-29): ebenso locker
  if (r.postponedToday) return t('Auf morgen geschoben: {want}. Morgen schau ich wieder vorbei.', { want });
  if (goal === 0) return t('Diese Woche ausgesetzt: {want}. Nächste Woche bin ich wieder dabei.', { want });
  if (r.weekdays) {
    if (r.doneToday) return t('Heute schon erledigt: {want}. Leg die Pfoten hoch.', { want });
    if (!r.weekdays.includes(isoWeekday(now))) return allDoneLine();
    if (r.untilTime) return t('Miau! Vergiss nicht: {when} wolltest Du {want}.', { want, when: whenText({ ...r, onDate: localDate(now) }, now) });
    if (r.atTime) return t('Miau! Vergiss nicht: Heute um {time} wolltest Du {want}.', { want, time: r.atTime });
    return t('Miau! Vergiss nicht: Heute wolltest Du {want}.', { want });
  }
  if (done >= goal) return t('{goal} von {goal}! Du wolltest {want}, und Du hast es durchgezogen. Ich schnurre.', { want, goal });
  // Noch kein Strich: Mit viel Zeit bleibt der Kater locker, erst wenn es knapp wird, drängelt er (Daria, 2026-11-16).
  // Gleiche Grenze wie die Reihenfolge der Karten (isRelaxed).
  if (done === 0 && r.preferredDay === isoWeekday(now))
    return t('Heute ist Dein Lieblingstag für {want}. Ich schau Dir dabei zu.', { want });
  if (done === 0 && isRelaxed(r, now))
    return r.preferredDay
      ? t('Du willst diese Woche {goal}× {want}, am liebsten am {day}. Bis dahin lehne ich mich zurück.', { want, goal, day: weekdayLong(r.preferredDay) })
      : t('Du willst diese Woche {goal}× {want}. Noch {days} Tage, ich lehne mich entspannt zurück.', { want, goal, days: 8 - isoWeekday(now) });
  if (done === 0) return t('Shshshsh, Du wolltest diese Woche {goal}× {want}. Ich sehe noch keinen einzigen Strich.', { want, goal });
  if (goal - done === 1) return t('Nur noch einmal {want}, dann gehört die Woche Dir. Ich hab schon die Brille geputzt.', { want });
  return t('{done} von {goal}! Du wolltest {want}, und es läuft. Noch {rest}×.', { want, goal, done, rest: goal - done });
}

/** Die Erinnerung, um die sich der Kater gerade kümmert: zuerst fällige, dann die mit dem meisten Rückstand */
export function katerFocus(list: Reminder[], now = new Date()): Reminder | undefined {
  const due = list.filter((r) => dueToday(r, now));
  // Pflichttermine vor optionalen
  const must = due.filter((r) => r.onDate && r.required !== false);
  // Ohne Fälliges: lieber eine Routine mit Rückstand als eine, die heute frei hat
  const rest = list.filter((r) => !r.weekdays || r.doneToday || r.skippedToday || r.weekdays.includes(isoWeekday(now)));
  const pool = must.length ? must : due.length ? due : rest;
  // Aufgaben mit viel Puffer zuletzt (Daria, 2026-11-16), sonst die mit dem meisten Rückstand
  const relaxed = (r: Reminder) => (isRelaxed(r, now) ? 1 : 0);
  return [...pool].sort((a, b) => relaxed(a) - relaxed(b) || goalOf(b) - b.doneThisWeek - (goalOf(a) - a.doneThisWeek))[0];
}

/**
 * Stimmung des Katers auf der Routine-Karte (Daria, 2026-11-12), später als kurzes Video. Abgestuft statt gleich
 * „sauer“: Er wird erst unruhig, besorgt oder enttäuscht, wenn wirklich Tage verstrichen sind. Zählt erst ab dem
 * Tag, an dem die Erinnerung angelegt wurde.
 */
export type KaterMood =
  | 'freut sich'
  | 'zufrieden'
  | 'optimistisch'
  | 'chillig'
  | 'entspannt'
  | 'gelangweilt'
  | 'neugierig'
  | 'ungeduldig'
  | 'unruhig'
  | 'etwas besorgt'
  | 'sauer'
  | 'enttäuscht'
  | 'verzweifelt';

