// Reine Datums- und Zähl-Logik der Erinnerungen, ohne Speicher und Netz (aus reminders.ts, 2026-11-15).
// So lässt sie sich ohne App testen (tests/reminderDates.test.ts).
import type { Reminder } from './reminders';

/** Montag 0:00 dieser Woche, Ortszeit */
export function weekStart(now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
export const dayStart = (now = new Date()) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
};
/** 1 = Montag … 7 = Sonntag */
export const isoWeekday = (d = new Date()) => ((d.getDay() + 6) % 7) + 1;

/**
 * Art einer einmaligen Erinnerung (Daria, 2026-11-10): „um“ ist ein Termin, „bis“ und „von … bis“ sind eine Aufgabe.
 * Wiederkehrende haben keine Art.
 */
export type ReminderKind = 'termin' | 'aufgabe';
export const kindOf = (r: Pick<Reminder, 'onDate' | 'atTime' | 'untilTime'>): ReminderKind | undefined =>
  !r.onDate ? undefined : r.atTime && !r.untilTime ? 'termin' : 'aufgabe';

/**
 * Einmalig ohne Datum (Daria, 2026-11-30: „To-dos mit Fälligkeit oder ohne“): weder Tag noch Wochenziel noch feste Tage.
 * Ohne Stapel liegt sie heute, bis sie erledigt ist. Auf einem Stapel liegt sie nur dort.
 */
export const isUndated = (r: Pick<Reminder, 'onDate' | 'perWeek' | 'weekdays'>) => !r.onDate && !r.perWeek && !r.weekdays?.length;
/** Einmalig: mit Tag oder ohne Datum */
export const isOnce = (r: Pick<Reminder, 'onDate' | 'perWeek' | 'weekdays'>) => !!r.onDate || isUndated(r);
/** Gehört nicht in die Tage, nur auf ihren Stapel: ohne Datum und auf einem Stapel */
export const onlyOnStack = (r: Pick<Reminder, 'onDate' | 'perWeek' | 'weekdays' | 'stackId'>) => !!r.stackId && isUndated(r);

/** Vorgenommen pro Woche, ohne Aussetzer: so viele Striche hat der Balken */
export const plannedGoalOf = (r: Pick<Reminder, 'perWeek' | 'weekdays' | 'onDate'>) => (r.onDate ? 1 : r.perWeek ?? r.weekdays?.length ?? 1);

/**
 * Wochenziel; jeder ausgesetzte Tag senkt es um eins (Daria, 2026-11-27, „Skip one“). Krank, Reise, Besuch (Maria,
 * 2026-12-29): an festen Tagen fällt jeder betroffene Tag weg, bei x-mal pro Woche bleibt das Ziel, solange genug
 * freie Tage übrig sind, sonst sinkt es auf die freien Tage.
 */
export const goalOf = (r: Pick<Reminder, 'perWeek' | 'weekdays' | 'onDate' | 'skippedThisWeek' | 'breakDaysThisWeek'>) => {
  if (r.onDate) return 1;
  const goal = plannedGoalOf(r) - (r.skippedThisWeek ?? 0);
  const off = r.breakDaysThisWeek ?? 0;
  return Math.max(0, r.perWeek ? Math.min(goal, 7 - off) : goal - off);
};

/** Heute ruht es: ausgesetzt (Pausentag) oder krank, auf Reise, Besuch */
export const pausedToday = (r: Pick<Reminder, 'skippedToday' | 'breakToday'>) => !!r.skippedToday || !!r.breakToday;

/**
 * Wie oft eine Aufgabe diese Woche nicht mehr zu schaffen ist, weil zu wenige Tage übrig sind (Daria, 2026-11-27).
 * Ein Tag zählt höchstens einmal; heute nur, solange sie heute weder erledigt noch ausgesetzt ist.
 */
export function outOfReachOf(r: Reminder, now = new Date()): number {
  if (isOnce(r)) return 0;
  const left = Math.max(0, goalOf(r) - r.doneThisWeek);
  const today = isoWeekday(now);
  const todayOpen = !r.doneToday && !pausedToday(r) && !r.postponedToday;
  const open = r.weekdays?.length
    ? r.weekdays.filter((d) => d > today || (d === today && todayOpen)).length
    : 7 - today + (todayOpen ? 1 : 0);
  return Math.max(0, left - open);
}

/**
 * Pausentage (Maria Arkadieff, 2026-12-29, 11:22: „1 pro woche und habit, wenn er mehr als 2 einheiten pro woche hat, und
 * man kann sie aber frei verteilen“, 11:23: „vorrat pro woche aber gilt für alle habits, also zusammengelegt“; ersetzt
 * „einmal pro Woche je Aufgabe“ vom 2026-11-27). Jedes Habit mit mehr als 2 Einheiten pro Woche bringt `SKIPS_PER_WEEK`
 * Pausentage in einen gemeinsamen Vorrat der Woche. Der Vorrat lässt sich frei auf alle Habits verteilen, auch mehrere
 * auf dasselbe und auf Habits mit 1 oder 2 Einheiten, und beginnt jede Woche neu (Lesart Koordinator). Schon genommene
 * Pausentage bleiben stehen, auch wenn der Vorrat danach kleiner wird.
 */
export const SKIPS_PER_WEEK = 1;
/** Ab so vielen Einheiten pro Woche bringt ein Habit Pausentage ein: mehr als 2 */
export const PAUSE_MIN_UNITS = 3;

/** Einheiten pro Woche: „x-mal pro Woche“ oder Zahl der festen Tage; einmalige haben keine */
export const pauseUnits = (r: Pick<Reminder, 'onDate' | 'perWeek' | 'weekdays'>) => (isOnce(r) ? 0 : (r.perWeek ?? r.weekdays?.length ?? 0));

/** Übrige Pausentage im gemeinsamen Vorrat dieser Woche, aus allen eigenen Aufgaben; nie unter null */
export function pausesLeft(list: Reminder[]): number {
  const pool = list.filter((r) => pauseUnits(r) >= PAUSE_MIN_UNITS).length * SKIPS_PER_WEEK;
  const used = list.reduce((n, r) => n + (isOnce(r) ? 0 : (r.skippedThisWeek ?? 0)), 0);
  return Math.max(0, pool - used);
}

/**
 * Aussetzen (Pausentag) geht bei wiederkehrenden Aufgaben, die heute noch offen sind, solange der Vorrat der Woche
 * (`pausesLeft`) nicht leer ist: feste Tage nur an einem ihrer Tage.
 */
export function canSkip(r: Reminder, left: number, now = new Date()): boolean {
  if (isOnce(r) || r.doneToday || pausedToday(r) || r.postponedToday) return false;
  if (left <= 0 || r.doneThisWeek >= goalOf(r)) return false;
  return !r.weekdays?.length || r.weekdays.includes(isoWeekday(now));
}

/**
 * Auf morgen schieben (Daria, 2026-11-29) geht bei offenen Aufgaben, die heute anstehen: einmalige von heute und
 * überfällige (sie wandern auf morgen) und „x-mal pro Woche“, solange morgen noch in dieser Woche liegt und das Ziel ab morgen noch zu
 * schaffen ist. Feste Wochentage nicht: Ihr Tag ist die Abmachung, dafür gibt es „Aussetzen“.
 */
export function canPostpone(r: Reminder, now = new Date()): boolean {
  if (r.doneToday || pausedToday(r) || r.postponedToday) return false;
  if (isOverdue(r, now)) return true;
  if (r.onDate) return r.onDate === localDate(now) && r.doneThisWeek === 0;
  if (r.weekdays?.length || !r.perWeek) return false;
  const left = goalOf(r) - r.doneThisWeek;
  return left > 0 && left <= 7 - isoWeekday(now);
}

/** Ab so vielen Tagen Puffer bleibt eine Aufgabe „x-mal pro Woche“ hinten und der Kater locker (Daria, 2026-11-16) */
export const RELAXED_SLACK = 2;

/** x-mal pro Woche: Tage, die in dieser Woche übrig bleiben (heute mitgezählt), minus wie oft sie noch dran ist */
export const slackOf = (r: Pick<Reminder, 'perWeek' | 'weekdays' | 'onDate' | 'doneThisWeek' | 'skippedThisWeek'>, now = new Date()) =>
  8 - isoWeekday(now) - (goalOf(r) - r.doneThisWeek);

/**
 * Hat diese Aufgabe noch Zeit (Daria, 2026-11-16: „sollte nicht schon am Anfang der Woche vorn stehen“)?
 * Nur „x-mal pro Woche“, noch nicht geschafft, mindestens zwei Tage Puffer und der Lieblingstag noch nicht erreicht.
 */
export function isRelaxed(r: Reminder, now = new Date()): boolean {
  if (!r.perWeek || r.onDate || r.weekdays?.length || r.doneThisWeek >= goalOf(r)) return false;
  if (r.preferredDay && isoWeekday(now) >= r.preferredDay) return false;
  return slackOf(r, now) >= RELAXED_SLACK;
}

/** Ortsdatum als „JJJJ-MM-TT“ */
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (n: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + n);
  return d;
};

/**
 * Überfällig (Maria, 2026-12-22: „Verpasstes bleibt liegen“): eine Pflicht-Aufgabe, deren Tag vorbei ist und die nicht
 * erledigt wurde. Sie fällt nicht mehr still aus der Liste, sondern liegt heute oben, bis sie erledigt, verschoben oder
 * beendet ist. Termine („um“) nicht: Nach denen fragt der Kater (`RoutineDays.open`). Optionale auch nicht.
 */
export const isOverdue = (r: Pick<Reminder, 'onDate' | 'atTime' | 'untilTime' | 'required'>, now = new Date()) =>
  !!r.onDate && r.onDate < localDate(now) && kindOf(r) === 'aufgabe' && r.required !== false;

/** Fällig heute: feste Tage, wenn heute einer ist; x-mal pro Woche, solange das Ziel nicht erreicht ist */
export function dueToday(r: Reminder, now = new Date()): boolean {
  if (r.doneToday || pausedToday(r) || r.postponedToday) return false;
  if (isOverdue(r, now)) return true;
  if (r.onDate) return r.onDate === localDate(now) && r.doneThisWeek === 0;
  if (r.weekdays) return r.weekdays.includes(isoWeekday(now));
  return r.doneThisWeek < goalOf(r);
}

/**
 * Wann eine Erinnerung fällig ist (Daria, 2026-11-13): einmalige zum „bis“ oder „um“, feste Tage zur Uhrzeit am
 * nächsten dieser Tage (heute nur, wenn noch nicht erledigt). Ohne Uhrzeit und bei x-mal pro Woche `null`.
 */
export function dueAt(r: Reminder, now = new Date()): Date | null {
  const at = (day: Date, hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date(day);
    d.setHours(h, m, 0, 0);
    return d;
  };
  if (r.onDate) {
    const time = r.untilTime ?? r.atTime;
    if (!time) return null;
    const [y, mo, d] = r.onDate.split('-').map(Number);
    return at(new Date(y, mo - 1, d), time);
  }
  const dayTime = r.untilTime ?? r.atTime;
  if (r.weekdays?.length && dayTime) {
    for (let i = 0; i < 8; i++) {
      if (i === 0 && (r.doneToday || pausedToday(r))) continue;
      const day = addDays(i, now);
      if (r.weekdays.includes(isoWeekday(day))) return at(day, dayTime);
    }
  }
  return null;
}

/** Markierung im Post: „Joggen gehen 2/4“ */
export const routineLabel = (r: Reminder, doneAfter = r.doneThisWeek + 1) =>
  `${capitalize(r.want)} ${Math.min(doneAfter, goalOf(r))}/${goalOf(r)}`;

/** „joggen gehen“ → „Joggen gehen“, für Titel und Markierung */
/**
 * Me-Challenge mit Dauer (Blatt H „Tag 12 von 30“): der wievielte Tag heute ist. `null` ohne Dauer oder vor dem
 * ersten Tag; nach dem letzten Tag `over`, die Zahl bleibt beim letzten.
 */
export function challengeDay(r: Pick<Reminder, 'challengeDays' | 'challengeFrom'>, now = new Date()): { day: number; of: number; over: boolean } | null {
  if (!r.challengeDays || !r.challengeFrom) return null;
  const [y, m, d] = r.challengeFrom.split('-').map(Number);
  const day = Math.round((dayStart(now).getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000) + 1;
  if (day < 1) return null;
  return { day: Math.min(day, r.challengeDays), of: r.challengeDays, over: day > r.challengeDays };
}

export const capitalize = (s: string) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);

/** „9:00“ oder „18:30“ */
export const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** Ohne Uhrzeit im Feld „Bis“: Die Frist endet mit dem Tag (Daria, 2026-11-16) */
export const END_OF_DAY = '23:59';

/**
 * Feld „Bis“ bei einmaligen Erinnerungen (Daria, 2026-11-16: „ich hätte hier gern den Tag eingegeben“):
 * „18:00“, „22.11.“ oder „22.11. 18:00“. `date` nur mit Tag, `time` nur mit Uhrzeit. `null`, wenn nichts davon passt.
 */
export function parseUntil(value: string, now = new Date()): { date?: string; time?: string } | null {
  const v = value.trim();
  if (TIME.test(v)) return { time: v };
  const m = v.match(/^(\S+?)(?:,?\s+(?:um\s+)?(\S+))?$/);
  if (!m) return null;
  const date = parseDate(m[1], now);
  if (!date) return null;
  if (!m[2]) return { date };
  return TIME.test(m[2]) ? { date, time: m[2] } : null;
}

/**
 * Datum, wie man es tippt: „2.12“, „2.12.“, „02.12.“, „24.12.26“ oder „24.12.2026“ → „2026-12-24“; ohne Jahr der
 * nächste solche Tag ab heute. Komma oder Schrägstrich statt Punkt gehen auch (Daria, 2026-11-26: Zahlentastaturen
 * bieten oft nur das Komma an).
 */
const DATE = /^(\d{1,2})[.,/](\d{1,2})(?:[.,/](\d{2}|\d{4})?)?$/;
export function parseDate(value: string, now = new Date()): string | null {
  const m = value.trim().match(DATE);
  if (!m) return null;
  const [d, mo] = [Number(m[1]), Number(m[2])];
  const today = localDate(now);
  const valid = (year: number) => {
    const c = new Date(year, mo - 1, d);
    return c.getMonth() === mo - 1 && c.getDate() === d ? localDate(c) : null;
  };
  if (m[3]) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const date = valid(year);
    return date && date >= today ? date : null;
  }
  // Ohne Jahr: dieses Jahr, sonst nächstes, sonst bis zum nächsten Schaltjahr (29.02.)
  for (let year = now.getFullYear(); year <= now.getFullYear() + 4; year++) {
    const date = valid(year);
    if (date && date >= today) return date;
  }
  return null;
}

/**
 * Warum ein Datum nicht geht (Daria, 2026-11-26: ruhige Meldung statt stiller Übernahme): `past`, wenn der Tag mit
 * Jahr schon vorbei ist, `format` bei allem anderen, `null`, wenn es passt oder das Feld leer ist.
 */
export function dateIssue(value: string, now = new Date()): 'past' | 'format' | null {
  const v = value.trim();
  if (!v || parseDate(v, now)) return null;
  const m = v.match(DATE);
  if (m?.[3]) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const c = new Date(year, Number(m[2]) - 1, Number(m[1]));
    if (c.getMonth() === Number(m[2]) - 1 && c.getDate() === Number(m[1])) return 'past';
  }
  return 'format';
}

/** Noch unfertig getippt („2“, „2.“, „2.1“, „2.12.20“): beim Tippen noch keine Fehlermeldung */
export const datePartial = (value: string) => /^\d{1,2}(?:[.,/](?:\d{1,2}(?:[.,/]\d{0,4})?)?)?$/.test(value.trim());

/** Ein Tag der laufenden Woche auf der ausgeklappten Karte (Daria, 2026-11-28: „Aufdröselung des Fortschritts“) */
export type WeekDayState = 'done' | 'skipped' | 'missed' | 'today' | 'coming' | 'free';

/**
 * Montag bis Sonntag dieser Woche für eine wiederkehrende Aufgabe: erledigt, ausgesetzt, verpasst (nur bei festen
 * Tagen, x-mal pro Woche hat keinen Pflichttag), heute, kommt noch oder frei. `done` und `skipped` sind Tage als
 * „JJJJ-MM-TT“.
 */
export function weekBreakdown(
  r: Pick<Reminder, 'weekdays' | 'doneToday' | 'skippedToday' | 'breakToday'>,
  done: ReadonlySet<string>,
  skipped: ReadonlySet<string>,
  now = new Date(),
): { day: string; weekday: number; state: WeekDayState }[] {
  const today = localDate(now);
  const start = weekStart(now);
  return Array.from({ length: 7 }, (_, i) => {
    const day = localDate(addDays(i, start));
    const weekday = i + 1;
    const planned = !r.weekdays?.length || r.weekdays.includes(weekday);
    let state: WeekDayState;
    if (done.has(day) || (day === today && r.doneToday)) state = 'done';
    else if (skipped.has(day) || (day === today && pausedToday(r))) state = 'skipped';
    else if (!planned) state = 'free';
    else if (day < today) state = r.weekdays?.length ? 'missed' : 'free';
    else state = day === today ? 'today' : 'coming';
    return { day, weekday, state };
  });
}

/**
 * Wie ein vergangener Tag im Kalender steht (Daria, 2026-11-30: „Tage sehen, an denen ich alles erledigt habe“):
 * - `all`: etwas geschafft und nichts ausgefallen. Nur dieser Tag ist ganz gefüllt.
 * - `partial`: geschafft und ausgefallen am selben Tag. Ein Bogen zeigt den Anteil `share` des Geschafften.
 * - `missed`: nur ausgefallen, schraffiert wie bisher.
 * Gezählt wird je Eintrag. Termine fallen nie aus (`RoutineDays.openBy`), Ausgesetztes zählt nicht.
 */
export type DayState = { state: 'all' | 'partial' | 'missed' | 'none'; share: number };
export function dayState(done: number, missed: number): DayState {
  if (done && !missed) return { state: 'all', share: 1 };
  if (done) return { state: 'partial', share: done / (done + missed) };
  if (missed) return { state: 'missed', share: 0 };
  return { state: 'none', share: 0 };
}
