// Zeilen der Tagesansicht im Kalender (Blatt F, Maria 2026-12-28): ein gewöhnlicher Tag nach Uhrzeit, ohne Stapel.
// Vergangenes bleibt grau stehen, eine Linie zeigt die Uhrzeit. Ohne Speicher, Netz und Texte, damit es sich ohne App
// testen lässt (tests/dayRows.test.ts). Die Wörter setzt die Ansicht (apps/kalender).
import { challengeDay, END_OF_DAY, isOverdue, isUndated, isoWeekday, localDate, pausedToday } from './reminderDates';
import type { CalendarEvent } from './calendar';
import { doneOn, entryKind, isUndatedEntry, occursOn, type GroupAnswer, type GroupEntry } from './groupEntryDates';
import type { Daytime, Reminder } from './reminders';
import type { SavedShowcaseEvent } from './savedEvents';
import { busyOf, clockOf, minutesOf, SUGGEST_DEFAULT_MINUTES, suggestTimes, type Suggestion } from './suggestTimes';
import { titleMinutes } from './urgency';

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
  /** Heute abgehakt; ein Tippen aufs Zeichen nimmt es zurück */
  done?: boolean;
  place?: string;
  /** Name des verbundenen Kalenders oder des Schaufensters */
  calendar?: string;
  /** `me`: eigener Name, wenn Du dabei bist (Zeichen „Ist dabei“ aus Blatt F) */
  group?: { name: string; byName?: string; myAnswer?: GroupAnswer; with: string[]; me?: string };
  /** Eingeschoben vor dem Tagesbeginn oder nach dem Feierabend, weil es auch früh oder spät passt (Blatt M) */
  fits?: 'early' | 'late';
  /** Habit: jeden Tag, oder wie oft es diese Woche noch ansteht („diese Woche noch 5-mal“) */
  habit?: { daily: boolean; left?: number; challenge?: { day: number; of: number } };
  /** Abends: für heute angesetzt, bleibt deshalb stehen („Aufgabe mit Frist“) */
  deadline?: boolean;
  /** Geschätzte Dauer in Minuten (die längere bei einer Spanne) und passende Tageszeiten (Blatt I) */
  minutes?: number;
  daytimes?: Daytime[];
  /** Sehr wichtige Frist: roter Punkt statt ○ (Blatt F) */
  important?: boolean;
  /** Wartet unter „Ab 08:00“ oder „Morgen zu tun“: blass, aber abhakbar */
  waiting?: boolean;
  /** Vorgeschlagene Uhrzeit (Blatt I): Zeichen „Vorschlag“, Zeit blass, antippen öffnet die Wahl */
  suggestion?: Suggestion;
  /** Steht unter „Ohne Uhrzeit“: kein Vorschlag, weil nichts frei ist oder Du heute keinen willst */
  unplanned?: boolean;
  /** Ohne Platz heute: wann an einem der nächsten Tage Zeit dafür wäre (`laterSuggestions`) */
  later?: { day: string; start: number; length: number };
};

/**
 * Passende Zeiten (Blatt I), heute zwischen Tagesbeginn und Feierabend. Ohne `plan` bleibt es beim Einschieben unter
 * der Linie (Raster, ältere Aufrufe). `on`: Schalter „Passende Zeiten vorschlagen“; aus steht Offenes ohne Vorschlag
 * unter „Ohne Uhrzeit“.
 */
export type DayPlan = {
  on: boolean;
  /** Haken je Erinnerung (`done_at`), die letzten 90 Tage */
  history?: ReadonlyMap<string, string[]>;
  /** Heute eingeschoben, je Zeilenschlüssel „HH:MM“ */
  placed?: Readonly<Record<string, string>>;
  /** Zeilenschlüssel ohne Vorschlag: heute nicht, oder für diesen Eintrag ausgeschaltet */
  skip?: ReadonlySet<string>;
  /** Fahrzeit vor einem Termin in Minuten: Sie ist belegt wie der Termin („Losfahren“, Blatt F) */
  travel?: (row: DayRow) => number | undefined;
};

/** Tagesbeginn und Feierabend, „HH:MM“ (Blatt M) */
export type DayTimes = { start: string; end: string };
/** Ohne Einstellung: 08:00 und 21:00 (Blatt M, Maria Arkadieff, 2026-12-28) */
export const DAY_TIMES: DayTimes = { start: '08:00', end: '21:00' };

export type DayView = {
  rows: DayRow[];
  /** Vor dieser Zeile steht die Linie mit der Uhrzeit; nur heute */
  nowAt: number | null;
  /**
   * Ab dieser Zeile steht Offenes, das nicht eingeschoben wird: vor dem Tagesbeginn unter „Ab 08:00“, nach dem
   * Feierabend unter „Morgen zu tun“. Es lässt sich dort weiter abhaken.
   */
  section?: { at: number; kind: 'later' | 'tomorrow' | 'untimed'; from?: string };
};

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const clock = (t?: string) => (t && t !== END_OF_DAY ? t : undefined);

/**
 * Alles, was an `day` ansteht, in der Reihenfolge der Ansicht. Heute: Ganztägiges oben, dann nach Uhrzeit bis jetzt,
 * die Linie, danach was ohne Uhrzeit noch offen ist (seit gestern Überfälliges vorn), dann der Rest des Tages, zuletzt
 * was seit zwei Tagen oder länger überfällig ist.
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
    times,
    plan,
  }: { list: Reminder[]; events: CalendarEvent[]; saved?: SavedShowcaseEvent[]; group?: GroupEntry[]; me?: string | null; times?: DayTimes; plan?: DayPlan },
): DayView {
  const today = localDate(now);
  const nowTime = hhmm(now);
  const isToday = day === today;
  const [y, m, d] = day.split('-').map(Number);
  const weekday = isoWeekday(new Date(y, m - 1, d));
  const rows: DayRow[] = [];
  const source = new Map<string, Reminder>();

  for (const r of list) {
    const recurring = !r.onDate && (!!r.weekdays?.length || !!r.perWeek);
    const overdue = isToday && !r.doneToday && isOverdue(r, now);
    let shown = false;
    if (r.onDate) shown = r.onDate === day || overdue;
    else if (r.weekdays?.length) shown = r.weekdays.includes(weekday) && !(isToday && (pausedToday(r) || r.postponedToday));
    else if (r.perWeek) shown = isToday && !pausedToday(r) && !r.postponedToday && (r.doneToday || r.doneThisWeek < r.perWeek);
    // Ohne Tag liegt sie heute, bis sie erledigt ist; auf einem Stapel nur dort (wie in KiezCoins)
    else if (isUndated(r)) shown = isToday && !r.stackId && !r.doneToday;
    if (!shown) continue;
    const done = isToday && r.doneToday;
    const time = overdue ? undefined : (r.atTime ?? clock(r.untilTime));
    const until = !!time && !r.atTime;
    const endTime = r.atTime ? clock(r.untilTime) : undefined;
    source.set(`r:${r.id}`, r);
    rows.push({
      key: `r:${r.id}`,
      source: 'reminder',
      id: r.id,
      title: r.want,
      // Mit Uhrzeit ein Termin ●, auch „von … bis“ (Blatt F und G: Zahnarzt bis 13:30). Eine eingeplante Aufgabe vom
      // Stapel bleibt eine Aufgabe ○.
      sign: recurring ? (done ? 'habitDone' : 'habit') : r.atTime && !(r.untilTime && r.stackId) ? 'termin' : 'aufgabe',
      time,
      until: until || undefined,
      endTime,
      overdue: overdue || undefined,
      past: pastOf(day, today, nowTime, { done, time, until, endTime, termin: !recurring && !!r.atTime }),
      done: done || undefined,
      place: r.place,
      minutes: r.durationMax ?? r.durationMin ?? titleMinutes(r.want) ?? undefined,
      important: r.important,
      daytimes: r.daytimes,
      habit: recurring ? { daily: r.weekdays?.length === 7, left: r.perWeek ? Math.max(0, r.perWeek - r.doneThisWeek) : undefined, challenge: challengeOn(r, y, m, d) } : undefined,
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
      done: doneOn(e, day) || undefined,
      place: e.place,
      group: {
        name: e.groupName,
        byName: e.createdBy && e.createdBy !== me ? e.createdByName : undefined,
        myAnswer: mine?.answer,
        with: e.people.filter((p) => p.userId !== me && p.answer === 'yes').map((p) => p.name),
        ...(mine?.answer === 'yes' ? { me: mine.name || '·' } : {}),
      },
    });
  }

  // Überfälliges steht nicht mehr oben (Maria Arkadieff, 2026-12-29: „lange überfällig ist, mehrere Tage … man kann
  // davon ausgehen, dass das nicht mehr so dringend ist. Wie ein Termin, der heute stattfinden wird.“). Seit gestern
  // Überfälliges steht vorn bei dem, was heute ohne Uhrzeit offen ist. Was seit zwei Tagen oder länger überfällig ist,
  // steht hinter allem anderen des Tages, auch hinter den Terminen am Abend, je älter, desto weiter unten.
  const top = rows.filter((r) => r.allDay);
  const late = (r: DayRow) => overdueDays(source.get(r.key), today);
  const stale = rows.filter((r) => r.overdue && late(r) >= STALE_DAYS).sort((a, b) => late(a) - late(b));
  const recent = rows.filter((r) => r.overdue && !stale.includes(r));
  const untimed = [...recent, ...rows.filter((r) => !r.time && !r.allDay && !r.overdue)];
  const timed = rows.filter((r) => r.time).sort((a, b) => (a.time as string).localeCompare(b.time as string));
  const view = arrange({ top, untimed, timed }, { day, today, isToday, nowTime, now, times, source, plan });
  // Im Abschnitt „Ab 08:00“ oder „Morgen zu tun“ wartet es mit dem Rest
  if (view.section) for (const r of stale) r.waiting = true;
  return { ...view, rows: [...view.rows, ...stale] };
}

/** Überfällig ab so vielen Tagen gilt als lange überfällig und steht hinter den Terminen des Tages */
export const STALE_DAYS = 2;

/** Tage seit dem Datum einer überfälligen Aufgabe: gestern 1, vorgestern 2 */
function overdueDays(r: Reminder | undefined, today: string): number {
  if (!r?.onDate) return 0;
  const at = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  return Math.round((at(today) - at(r.onDate)) / 86_400_000);
}

type Parts = { top: DayRow[]; untimed: DayRow[]; timed: DayRow[] };
type Context = { day: string; today: string; isToday: boolean; nowTime: string; now: Date; times?: DayTimes; source: Map<string, Reminder>; plan?: DayPlan };

/** Ganztägiges oben, dann nach Uhrzeit bis jetzt, die Linie, was ohne Uhrzeit offen ist, der Rest des Tages */
function arrange({ top, untimed: allUntimed, timed: allTimed }: Parts, { day, today, isToday, nowTime, now, times, source, plan }: Context): DayView {
  let untimed = allUntimed;
  let timed = allTimed;
  if (!isToday) {
    for (const r of untimed) r.inserted = day > today || undefined;
    return { rows: [...top, ...timed, ...untimed], nowAt: null };
  }
  // Heute eingeschoben und dann erledigt: bleibt zu der Uhrzeit, zu der es eingeschoben war, in Liste und Raster gleich.
  // Vorher stand es in der Liste oben ohne Uhrzeit und im Raster in irgendeiner freien Lücke (Simulator 2026-12-30)
  const donePlaced = untimed.filter((r) => r.past && !!plan?.placed?.[r.key]);
  for (const r of donePlaced) {
    const placedAt = plan?.placed?.[r.key] as string;
    const end = minutesOf(placedAt) + (r.minutes ?? SUGGEST_DEFAULT_MINUTES);
    Object.assign(r, { time: placedAt, endTime: end < 24 * 60 ? clockOf(end) : undefined });
  }
  if (donePlaced.length) {
    untimed = untimed.filter((r) => !donePlaced.includes(r));
    timed = [...timed, ...donePlaced].sort((x, y) => (x.time as string).localeCompare(y.time as string));
  }
  const before = timed.filter((r) => (r.time as string) <= nowTime);
  const after = timed.filter((r) => (r.time as string) > nowTime);
  const doneUntimed = untimed.filter((r) => r.past);
  const openUntimed = untimed.filter((r) => !r.past);
  const head = [...top, ...doneUntimed, ...before];
  const at = head.length;
  // Vor dem Tagesbeginn: nur was auch früh passt; der Rest wartet unter „Ab 08:00“ vor den Terminen ab dann
  if (times && nowTime < times.start) {
    const early = openUntimed.filter((r) => source.get(r.key)?.fitsEarly);
    const rest = openUntimed.filter((r) => !early.includes(r));
    for (const r of early) Object.assign(r, { inserted: !r.overdue || undefined, fits: 'early' });
    for (const r of rest) r.waiting = true;
    if (!rest.length) return { rows: [...head, ...early, ...after], nowAt: at };
    const soon = after.filter((r) => (r.time as string) < times.start);
    const later = after.filter((r) => !soon.includes(r));
    const lead = [...head, ...early, ...soon];
    return { rows: [...lead, ...rest, ...later], nowAt: at, section: { at: lead.length, kind: 'later', from: times.start } };
  }
  // Nach dem Feierabend: nur was auch spät passt. Habits ohne Luft in der Woche bleiben bei heute, alles andere
  // rutscht nach „Morgen zu tun“ und verschwindet nicht.
  if (times && nowTime >= times.end) {
    // Heute selbst Eingeschobenes bleibt zu seiner Uhrzeit, auch nach Feierabend (Maria Arkadieff, 2026-12-30: „oder der
    // Abend wird optional verlängert“); vorher verschwand es um Feierabend wieder unter „Morgen zu tun“
    const placed = openUntimed.filter((r) => !!plan?.placed?.[r.key]);
    for (const r of placed) {
      const placedAt = plan?.placed?.[r.key] as string;
      const end = minutesOf(placedAt) + (r.minutes ?? SUGGEST_DEFAULT_MINUTES);
      Object.assign(r, { time: placedAt, endTime: end < 24 * 60 ? clockOf(end) : undefined, inserted: true });
    }
    const byTime = (rows: DayRow[]) => rows.sort((x, y) => (x.time as string).localeCompare(y.time as string));
    const started = byTime(placed.filter((r) => (r.time as string) <= nowTime));
    const coming = byTime([...after, ...placed.filter((r) => (r.time as string) > nowTime)]);
    const pool = openUntimed.filter((r) => !placed.includes(r));
    const late = pool.filter((r) => source.get(r.key)?.fitsLate);
    // Eine Frist heute geht vor: Was für heute angesetzt ist, bleibt stehen, auch „bis 23:59“
    const due = pool.filter((r) => !late.includes(r) && source.get(r.key)?.onDate === day);
    const stay = pool.filter((r) => !late.includes(r) && !due.includes(r) && staysToday(source.get(r.key), now));
    const tomorrow = pool.filter((r) => !late.includes(r) && !due.includes(r) && !stay.includes(r));
    for (const r of late) Object.assign(r, { inserted: !r.overdue || undefined, fits: 'late' });
    // Frist heute ohne Uhrzeit steht wie in Blatt M mit „bis 23:59“ in der Zeitspalte
    for (const r of due) Object.assign(r, { deadline: true, ...(r.time ? {} : { time: '23:59', until: true }) });
    for (const r of tomorrow) r.waiting = true;
    // Vorbei und eingeschoben steht zu seiner Uhrzeit zwischen dem, was schon war, nicht hinter allem (Koordinator,
    // Simulator 2026-12-30: „Lesen 21:30“ stand vor „Pflanzen gießen 21:22“)
    const past = [...top, ...doneUntimed, ...byTime([...before, ...started])];
    const lead = [...past, ...late, ...coming, ...due, ...stay];
    return { rows: [...lead, ...tomorrow], nowAt: past.length, section: tomorrow.length ? { at: lead.length, kind: 'tomorrow' } : undefined };
  }
  if (plan) return planned(head, after, openUntimed, { now, nowTime, at, times: times ?? DAY_TIMES, plan });
  // Überfälliges ist nicht eingeschoben, es war für einen Tag angesetzt
  for (const r of openUntimed) if (!r.overdue) r.inserted = true;
  return { rows: [...head, ...openUntimed, ...after], nowAt: at };
}

/**
 * Heute mit passenden Zeiten (Blatt I): Eingeschobenes steht wie ein Eintrag zu seiner Uhrzeit, der Rest bekommt einen
 * Vorschlag in einer freien Lücke. Was keinen bekommt, steht am Ende unter „Ohne Uhrzeit“.
 */
function planned(
  head: DayRow[],
  after: DayRow[],
  open: DayRow[],
  { now, nowTime, at, times, plan }: { now: Date; nowTime: string; at: number; times: DayTimes; plan: DayPlan },
): DayView {
  const timed = [...after];
  const rest: DayRow[] = [];
  for (const r of open) {
    const placedAt = plan.placed?.[r.key];
    if (placedAt) {
      const end = minutesOf(placedAt) + (r.minutes ?? SUGGEST_DEFAULT_MINUTES);
      Object.assign(r, { time: placedAt, endTime: end < 24 * 60 ? clockOf(end) : undefined, inserted: true });
      // Schon begonnen: steht vor der Linie, bleibt aber offen
      if (placedAt <= nowTime) head.push(r);
      else timed.push(r);
    } else rest.push(r);
  }
  const want = plan.on ? rest.filter((r) => !plan.skip?.has(r.key)) : [];
  const suggestions = suggestTimes(
    want.map((r) => ({ key: r.key, id: r.id, minutes: r.minutes, daytimes: r.daytimes })),
    {
      day: now,
      from: Math.max(minutesOf(nowTime), minutesOf(times.start)),
      end: minutesOf(times.end),
      busy: busyOf([...head, ...timed].map((r) => ({ ...r, travel: plan.travel?.(r) }))),
      history: plan.history,
    },
    now,
  );
  const none: DayRow[] = [];
  for (const r of rest) {
    const s = suggestions.get(r.key);
    if (s) Object.assign(r, { time: clockOf(s.start), suggestion: s });
    else if (plan.on) Object.assign(r, { unplanned: true });
    (s ? timed : none).push(r);
  }
  timed.sort((a, b) => (a.time as string).localeCompare(b.time as string));
  // Vor der Linie: Ganztägiges und Erledigtes oben, dann nach Uhrzeit, auch was schon begonnen hat
  const top = head.slice(0, at).filter((r) => !r.time);
  const before = head.filter((r) => r.time).sort((a, b) => (a.time as string).localeCompare(b.time as string));
  const lead = [...top, ...before];
  return { rows: [...lead, ...timed, ...none], nowAt: lead.length, section: none.length ? { at: lead.length + timed.length, kind: 'untimed' } : undefined };
}

/**
 * Habit, das abends nicht auf morgen rutscht (Maria, 2026-12-28): an Wochentagen geplant, oder „x-mal pro Woche“ ohne
 * Luft, also nicht mehr genug Tage übrig. Bei 5 von 7 darf es am Montag auf morgen, am Sonntag nicht.
 */
function staysToday(r: Reminder | undefined, now: Date): boolean {
  if (!r || r.onDate) return false;
  if (r.weekdays?.length) return true;
  if (!r.perWeek) return false;
  const left = r.perWeek - r.doneThisWeek;
  return left > 7 - isoWeekday(now);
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

/** Me-Challenge an diesem Tag („Tag 12 von 30“, Blatt H); nach dem letzten Tag nichts mehr */
function challengeOn(r: Reminder, y: number, m: number, d: number) {
  const c = challengeDay(r, new Date(y, m - 1, d));
  return c && !c.over ? { day: c.day, of: c.of } : undefined;
}
