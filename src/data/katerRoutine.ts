import { getLanguage, localeTag, t } from './texts';
import { addDays, capitalize, dueToday, END_OF_DAY, goalOf, isoWeekday, isRelaxed, isUndated, localDate, weekStart, type Reminder } from './reminders';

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

/** Einmalig: „Heute bis 18:00“, „Morgen um 9:00“, „Do, 12.11. von 9:00 bis 11:00“, „bis Sa, 22.11.“ */
export function whenText(r: Pick<Reminder, 'onDate' | 'atTime' | 'untilTime'>, now = new Date()): string {
  const day = dayName(r.onDate ?? '', now);
  // Frist bis zu einem Tag (Daria, 2026-11-16)
  if (!r.atTime && r.untilTime === END_OF_DAY) {
    if (r.onDate === localDate(now)) return t('bis heute');
    if (r.onDate === localDate(addDays(1, now))) return t('bis morgen');
    return t('bis {day}', { day });
  }
  if (r.atTime && r.untilTime) return t('{day} von {from} bis {until}', { day, from: r.atTime, until: r.untilTime });
  if (r.untilTime) return t('{day} bis {until}', { day, until: r.untilTime });
  if (r.atTime) return t('{day} um {at}', { day, at: r.atTime });
  return day;
}

/** „Heute“, „Morgen“ oder „Do, 12.11.“ für ein Datum „JJJJ-MM-TT“ */
export function dayName(date: string, now = new Date()): string {
  if (date === localDate(now)) return t('Heute');
  if (date === localDate(addDays(1, now))) return t('Morgen');
  const [y, m, d] = date.split('-').map(Number);
  const wd = isoWeekday(new Date(y, m - 1, d));
  return `${weekdayShort(wd)}, ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}

/** „4× pro Woche“, „Mo, Mi, Fr · 18:00“, „Mo, Mi bis 10:00“ oder „Morgen um 9:00“ */
export function goalText(r: Reminder): string {
  if (isUndated(r)) return t('Irgendwann');
  if (r.onDate) return `${whenText(r)} · ${r.required === false ? t('Optional') : t('Pflicht')}`;
  if (r.perWeek)
    return r.preferredDay
      ? t('{n}× pro Woche · am liebsten {day}', { n: r.perWeek, day: weekdayShort(r.preferredDay) })
      : t('{n}× pro Woche', { n: r.perWeek });
  // Alle sieben Tage heißen „Jeden Tag“ statt einer Liste (2026-11-30)
  const days = r.weekdays?.length === 7 ? t('Jeden Tag') : (r.weekdays ?? []).map(weekdayShort).join(', ');
  if (r.atTime && r.untilTime) return t('{day} von {from} bis {until}', { day: days, from: r.atTime, until: r.untilTime });
  if (r.untilTime) return t('{day} bis {until}', { day: days, until: r.untilTime });
  return r.atTime ? `${days} · ${r.atTime}` : days;
}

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

const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** Langer Tagesname, 1 = Montag … 7 = Sonntag; andere Sprachen vom System (Intl) */
export function weekdayLong(day: number): string {
  if (getLanguage() === 'de') return WEEKDAYS_LONG[day - 1];
  try {
    return new Intl.DateTimeFormat(localeTag(), { weekday: 'long' }).format(new Date(2024, 0, day));
  } catch {
    return WEEKDAYS_LONG[day - 1];
  }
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

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export function katerMood(r: Reminder, now = new Date()): KaterMood {
  const goal = goalOf(r);
  if (r.doneToday) return 'freut sich';
  // Ausgesetzt: Der Kater ist nicht enttäuscht (Daria, 2026-11-27)
  if (r.skippedToday || r.postponedToday || goal === 0) return 'chillig';
  if (r.doneThisWeek >= goal) return 'zufrieden';
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = localDate(now);

  // Einmalig: Termin „um“ oder Aufgabe „bis“
  if (r.onDate) {
    if (r.onDate > today) return r.required === false ? 'neugierig' : 'chillig';
    const at = r.untilTime ?? r.atTime;
    if (!at) return nowMin < 14 * 60 ? 'entspannt' : 'ungeduldig';
    const left = minutesOf(at) - nowMin;
    if (left < 0) return r.required === false ? 'gelangweilt' : 'enttäuscht';
    if (r.required === false) return 'neugierig';
    if (left <= 60) return 'unruhig';
    if (left <= 180) return 'ungeduldig';
    return 'entspannt';
  }

  if (isUndated(r)) return 'entspannt';

  // Wiederkehrend: erst ab Anlegen zählen
  const week0 = weekStart(now);
  const created = r.createdAt ? new Date(r.createdAt) : week0;
  const from = created > week0 ? created : week0;
  const fromDay = isoWeekday(from);
  const todayDay = isoWeekday(now);
  const doneBefore = r.doneThisWeek; // heute ist noch nichts erledigt (oben abgefangen)

  if (r.weekdays?.length) {
    const passed = r.weekdays.filter((d) => d >= fromDay && d < todayDay).length;
    // Ausgesetzte Tage zählen nicht als verpasst; heute ausgesetzt ist oben abgefangen
    const missed = Math.max(0, passed - doneBefore - (r.skippedThisWeek ?? 0));
    const dueToday = r.weekdays.includes(todayDay);
    if (missed >= 4) return 'verzweifelt';
    if (missed === 3) return 'enttäuscht';
    if (missed === 2) return dueToday ? 'sauer' : 'enttäuscht';
    if (missed === 1) return 'etwas besorgt';
    if (!dueToday) return doneBefore > 0 ? 'optimistisch' : 'chillig';
    // Mit „bis“ zählt die Zeit bis dahin, wie bei einmaligen (Daria, 2026-11-16)
    if (r.untilTime) {
      const left = minutesOf(r.untilTime) - nowMin;
      if (left < 0) return 'enttäuscht';
      if (left <= 60) return 'unruhig';
      if (left <= 180) return 'ungeduldig';
      return doneBefore > 0 ? 'optimistisch' : 'entspannt';
    }
    if (nowMin >= 20 * 60) return 'unruhig';
    if (nowMin >= 15 * 60) return 'ungeduldig';
    return doneBefore > 0 ? 'optimistisch' : 'entspannt';
  }

  // x-mal pro Woche: Wie viel Luft bleibt bis Sonntag?
  const daysLeft = 8 - todayDay;
  const possible = 8 - Math.max(fromDay, 1);
  const remaining = Math.min(goal, possible) - doneBefore;
  const slack = daysLeft - remaining;
  if (slack < 0) return remaining - daysLeft >= 2 ? 'verzweifelt' : 'enttäuscht';
  if (slack === 0) return nowMin >= 18 * 60 ? 'unruhig' : 'ungeduldig';
  if (doneBefore > 0) return 'optimistisch';
  if (slack >= 4) return 'gelangweilt';
  if (slack >= 2) return 'chillig';
  return 'entspannt';
}
