// Zeilen der Tagesansicht im Kalender (Blatt F, Maria 2026-12-28): ein gewöhnlicher Tag nach Uhrzeit, ohne Stapel.
// Vergangenes bleibt grau stehen, eine Linie zeigt die Uhrzeit. Ohne Speicher, Netz und Texte, damit es sich ohne App
// testen lässt (tests/dayRows.test.ts). Die Wörter setzt die Ansicht (apps/kalender).
import { END_OF_DAY, isOverdue, isUndated, isoWeekday, localDate } from './reminderDates';
import type { CalendarEvent } from './calendar';
import { doneOn, entryKind, isUndatedEntry, occursOn, type GroupAnswer, type GroupEntry } from './groupEntryDates';
import type { Reminder } from './reminders';
import type { SavedShowcaseEvent } from './savedEvents';

/**
 * Zeichen in der festen Spalte: Termin ●, Aufgabe ○, Habit als Quadrat (offen/geschafft), verbundener Kalender
 * gestrichelt, gemerkter Schaufenster-Termin gelb
 */
export type DaySign = 'termin' | 'aufgabe' | 'habit' | 'habitDone' | 'linked' | 'saved';

export type DayRow = {
  /** `r:`, `e:`, `s:` oder `g:` mit der id, wie die Karten in KiezCoins */
  key: string;
  source: 'reminder' | 'event' | 'saved' | 'group';
  id: string;
  title: string;
  sign: DaySign;
  /** „HH:MM“; fehlt bei Einträgen ohne Uhrzeit */
  time?: string;
  /** Frist: die Zeitspalte zeigt „bis“ über der Uhrzeit */
  until?: boolean;
  /** Ende eines Termins mit „von … bis“ */
  endTime?: string;
  allDay?: boolean;
  /** Ohne Uhrzeit in den freien Teil des Tages gelegt („eingeschoben“) */
  inserted?: boolean;
  overdue?: boolean;
  /** Abgesagt (verbundener Kalender oder Schaufenster): durchgestrichen wie die Karte in KiezCoins */
  cancelled?: boolean;
  /** Vorbei, erledigt, abgesagt oder „Kann nicht“: grau */
  past: boolean;
  place?: string;
  /** Name des verbundenen Kalenders oder des Schaufensters */
  calendar?: string;
  group?: { name: string; byName?: string; myAnswer?: GroupAnswer; with: string[] };
};

export type DayView = {
  rows: DayRow[];
  /** Vor dieser Zeile steht die Linie mit der Uhrzeit; nur heute */
  nowAt: number | null;
};

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const clock = (t?: string) => (t && t !== END_OF_DAY ? t : undefined);

/**
 * Alles, was an `day` ansteht, in der Reihenfolge der Ansicht. Heute: Ganztägiges und Überfälliges oben, dann nach
 * Uhrzeit bis jetzt, die Linie, danach was ohne Uhrzeit noch offen ist, dann der Rest des Tages.
 */
export function dayRows(
  day: string,
  now: Date,
  {
    list,
    events,
    saved = [],
    group = [],
    me,
  }: { list: Reminder[]; events: CalendarEvent[]; saved?: SavedShowcaseEvent[]; group?: GroupEntry[]; me?: string | null },
): DayView {
  const today = localDate(now);
  const nowTime = hhmm(now);
  const isToday = day === today;
  const [y, m, d] = day.split('-').map(Number);
  const weekday = isoWeekday(new Date(y, m - 1, d));
  const rows: DayRow[] = [];

  for (const r of list) {
    const recurring = !r.onDate && (!!r.weekdays?.length || !!r.perWeek);
    const overdue = isToday && !r.doneToday && isOverdue(r, now);
    let shown = false;
    if (r.onDate) shown = r.onDate === day || overdue;
    else if (r.weekdays?.length) shown = r.weekdays.includes(weekday) && !(isToday && (r.skippedToday || r.postponedToday));
    else if (r.perWeek) shown = isToday && !r.skippedToday && !r.postponedToday && (r.doneToday || r.doneThisWeek < r.perWeek);
    // Ohne Tag liegt sie heute, bis sie erledigt ist; auf einem Stapel nur dort (wie in KiezCoins)
    else if (isUndated(r)) shown = isToday && !r.stackId && !r.doneToday;
    if (!shown) continue;
    const done = isToday && r.doneToday;
    const time = overdue ? undefined : (r.atTime ?? clock(r.untilTime));
    const until = !!time && !r.atTime;
    const endTime = r.atTime ? clock(r.untilTime) : undefined;
    rows.push({
      key: `r:${r.id}`,
      source: 'reminder',
      id: r.id,
      title: r.want,
      sign: recurring ? (done ? 'habitDone' : 'habit') : r.atTime && !r.untilTime ? 'termin' : 'aufgabe',
      time,
      until: until || undefined,
      endTime,
      overdue: overdue || undefined,
      past: pastOf(day, today, nowTime, { done, time, until, endTime, termin: !recurring && !!r.atTime }),
      place: r.place,
    });
  }

  for (const e of events) {
    const date = e.allDay ? e.start.slice(0, 10) : localDate(new Date(e.start));
    if (date !== day) continue;
    const time = e.allDay ? undefined : hhmm(new Date(e.start));
    const endTime = !e.allDay && e.end ? hhmm(new Date(e.end)) : undefined;
    const cancelled = e.status === 'cancelled';
    rows.push({
      key: `e:${e.id}`,
      source: 'event',
      id: e.id,
      title: e.title,
      sign: 'linked',
      time,
      endTime,
      allDay: e.allDay || undefined,
      cancelled: cancelled || undefined,
      past: cancelled || (e.allDay ? day < today : pastOf(day, today, nowTime, { done: false, time, endTime, termin: true })),
      place: e.location,
      calendar: e.calendar,
    });
  }

  // Gemerkt in KiezCoins: Termine aus Schaufenstern, Änderungen und Absagen kommen vom Team
  for (const e of saved) {
    const start = new Date(e.startsAt);
    if (localDate(start) !== day) continue;
    const time = hhmm(start);
    const endTime = e.endsAt && localDate(new Date(e.endsAt)) === day ? hhmm(new Date(e.endsAt)) : undefined;
    rows.push({
      key: `s:${e.id}`,
      source: 'saved',
      id: e.id,
      title: e.title,
      sign: 'saved',
      time,
      endTime,
      cancelled: e.cancelled || undefined,
      past: e.cancelled || pastOf(day, today, nowTime, { done: false, time, endTime, termin: true }),
      place: e.location,
      calendar: e.showcase || undefined,
    });
  }

  for (const e of group) {
    const undated = isUndatedEntry(e);
    if (undated ? !(isToday && !doneOn(e, today)) : !occursOn(e, day)) continue;
    const mine = e.people.find((p) => p.userId === me);
    // „Kann nicht“ bleibt grau stehen, wie die Karte in KiezCoins nach hinten rückt; so lässt sich die Antwort ändern
    const done = doneOn(e, day) || mine?.answer === 'no';
    const time = e.atTime ?? clock(e.untilTime);
    const until = !!time && !e.atTime;
    const endTime = e.atTime ? clock(e.untilTime) : undefined;
    rows.push({
      key: `g:${e.id}`,
      source: 'group',
      id: e.id,
      title: e.want,
      sign: entryKind(e) === 'termin' ? 'termin' : 'aufgabe',
      time,
      until: until || undefined,
      endTime,
      past: pastOf(day, today, nowTime, { done, time, until, endTime, termin: entryKind(e) === 'termin' }),
      place: e.place,
      group: {
        name: e.groupName,
        byName: e.createdBy && e.createdBy !== me ? e.createdByName : undefined,
        myAnswer: mine?.answer,
        with: e.people.filter((p) => p.userId !== me && p.answer === 'yes').map((p) => p.name),
      },
    });
  }

  const top = rows.filter((r) => r.allDay || r.overdue);
  const untimed = rows.filter((r) => !r.time && !r.allDay && !r.overdue);
  const timed = rows.filter((r) => r.time).sort((a, b) => (a.time as string).localeCompare(b.time as string));
  if (!isToday) {
    for (const r of untimed) r.inserted = day > today || undefined;
    return { rows: [...top, ...timed, ...untimed], nowAt: null };
  }
  const before = timed.filter((r) => (r.time as string) <= nowTime);
  const after = timed.filter((r) => (r.time as string) > nowTime);
  const doneUntimed = untimed.filter((r) => r.past);
  const openUntimed = untimed.filter((r) => !r.past);
  for (const r of openUntimed) r.inserted = true;
  const head = [...top, ...doneUntimed, ...before];
  return { rows: [...head, ...openUntimed, ...after], nowAt: head.length };
}

function pastOf(
  day: string,
  today: string,
  nowTime: string,
  { done, time, until, endTime, termin }: { done: boolean; time?: string; until?: boolean; endTime?: string; termin: boolean },
): boolean {
  if (day < today || done) return true;
  if (day > today || !time || until) return false;
  // Ein Termin ist vorbei, wenn er zu Ende ist; ein offenes Habit bleibt stehen, bis es geschafft ist
  return termin && (endTime ?? time) <= nowTime;
}
