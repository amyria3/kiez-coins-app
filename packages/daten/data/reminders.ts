import AsyncStorage from '@react-native-async-storage/async-storage';

import { normalizeLink } from '@kiezcoins/ui/lib/places';
import { supabase } from '../lib/supabase';
import { breakDaysInWeek, breakOn, type BreakReason } from './breaks';
import { loadBreaks } from './habitBreaks';
import { pastDayEntries, type PastEntry, type PastRow } from './pastDay';
import { weekStart, dayStart, isoWeekday, isOverdue, kindOf, localDate, addDays, routineLabel } from './reminderDates';
export { pausedToday, pausesLeft, pauseUnits, SKIPS_PER_WEEK, PAUSE_MIN_UNITS, weekStart, isoWeekday, kindOf, isOverdue, isUndated, isOnce, onlyOnStack, dayState, goalOf, plannedGoalOf, canSkip, canPostpone, outOfReachOf, localDate, addDays, dueToday, dueAt, routineLabel, capitalize, TIME, parseDate, parseUntil, dateIssue, datePartial, END_OF_DAY, isRelaxed, slackOf } from './reminderDates';
export type { ReminderKind } from './reminderDates';

/**
 * Erinnerungen (Routine, Daria, 2026-11-10). Antworten auf die Fragen: Documentation, kiez-coins/offen/2026-11-07_offen_erinnerungen.md.
 * - „Ich will …“ plus Ergänzung (`want`), optional eine Beschreibung.
 * - Ziel x-mal pro Woche, feste Wochentage mit Uhrzeit oder einmal an einem Tag („heute bis 18:00“, „morgen um 9:00“,
 *   „morgen von 9:00 bis 11:00“, Migration 20261110000200).
 * - Der Kater meldet sich vorerst nur in der App, zwischen 8 und 20 Uhr höchstens dreimal am Tag.
 * Tabellen: Migration 20261110000100_erinnerungen.
 */
export type Reminder = {
  id: string;
  want: string;
  description?: string;
  perWeek?: number;
  /** x-mal pro Woche: Lieblingstag, 1 = Montag … 7 = Sonntag (Daria, 2026-11-16) */
  preferredDay?: number;
  /** 1 = Montag … 7 = Sonntag */
  weekdays?: number[];
  /** „HH:MM“: Uhrzeit bei festen Tagen, bei einmaligen „um“ bzw. „von“ */
  atTime?: string;
  /** Einmalig: Tag als „JJJJ-MM-TT“ */
  onDate?: string;
  /** „bis HH:MM“, einmalig und bei festen Tagen (Daria, 2026-11-16) */
  untilTime?: string;
  /** Einmalig: Pflicht oder optional (Daria, 2026-11-10) */
  required?: boolean;
  /** Angelegt am (ISO), für die Stimmung des Katers */
  createdAt?: string;
  /** Ort, Telefon und Link (Daria, 2026-11-13, Migration 20261113000600) */
  place?: string;
  phone?: string;
  link?: string;
  /** Mit „Starten (mit Post)“ begonnene Me-Challenge, solange sie offen ist (Daria, 2026-11-16) */
  startedChallengeId?: string;
  /** Erledigt in dieser Woche (ab Montag) */
  doneThisWeek: number;
  doneToday: boolean;
  /** Ausgesetzte Tage (Pausentage) dieser Woche; der Vorrat ist gemeinsam für alle Habits (`pausesLeft`) */
  skippedThisWeek?: number;
  skippedToday?: boolean;
  /** Krank, auf Reise oder Besuch heute (`habit_breaks`): gilt für alle Habits, verbraucht keinen Pausentag */
  breakToday?: BreakReason;
  /** Tage dieser Woche mit solcher Pause; bei festen Tagen nur die eigenen. Senkt das Wochenziel (`goalOf`). */
  breakDaysThisWeek?: number;
  /** Auf morgen geschoben (Daria, 2026-11-29): heute ruht sie, morgen ist sie wieder da. Nur „x-mal pro Woche“. */
  postponedToday?: boolean;
  /** Stapel, auf dem sie liegt (Daria, 2026-11-30, Migration 20261130000300) */
  stackId?: string;
  /**
   * Mitteilung so viele Minuten vor der Uhrzeit (Maria, 2026-12-21, Migration 20261221000100_push_erinnerungen).
   * Fehlt: Standard, 60 vor „um“ und „von“, 180 vor „bis“. 0: keine Mitteilung.
   */
  remindBefore?: number;
  /** Darf auch vor dem Tagesbeginn oder nach dem Feierabend eingeschoben werden (Blatt M, Migration 20261229000500) */
  fitsEarly?: boolean;
  /** Keine passenden Zeiten vorschlagen („Für dieses Habit keine Vorschläge“, Blatt I); fehlt = Vorschläge an */
  noSuggest?: boolean;
  fitsLate?: boolean;
  /** Geschätzte Dauer in Minuten, fest oder als Spanne bis `durationMax` (Blatt I, Migration 20261229000600) */
  durationMin?: number;
  durationMax?: number;
  /** Passt am besten: keine, eine oder mehrere Tageszeiten (Blatt I, Migration 20261229000600) */
  daytimes?: Daytime[];
  /** Sehr wichtige Frist: roter Punkt (Blatt F, Migration 20261229000700) */
  important?: boolean;
  /** Me-Challenge mit Dauer (Blatt H „Tag 12 von 30“, Migration 20261229002000): Zahl der Tage und erster Tag */
  challengeDays?: number;
  challengeFrom?: string;
  /** Alle Links (Blatt H: „Links zu Habits, z. B. Spotify, YouTube, beliebig“); der erste steht auch in `link` */
  links?: string[];
};

export type Daytime = 'morning' | 'midday' | 'evening';
export const DAYTIMES: Daytime[] = ['morning', 'midday', 'evening'];

/** Dauer und Tageszeit; leer ist „keine Angabe“ */
export type ReminderPlan = { durationMin: number | null; durationMax: number | null; daytimes: Daytime[] };

export type ReminderInput = {
  want: string;
  description?: string;
  perWeek?: number;
  preferredDay?: number;
  weekdays?: number[];
  atTime?: string;
  onDate?: string;
  untilTime?: string;
  required?: boolean;
  place?: string;
  phone?: string;
  link?: string;
  /** Einmalig ohne Datum (Daria, 2026-11-30): `onDate` bleibt leer, ohne Uhrzeit */
  undated?: boolean;
  /** Stapel; `null` nimmt sie vom Stapel, fehlt das Feld, bleibt die Spalte unberührt */
  stackId?: string | null;
  /** Minuten vor der Uhrzeit; `null` ist der Standard, fehlt das Feld, bleibt die Spalte unberührt */
  remindBefore?: number | null;
  /** Dauer und Tageszeit; fehlt das Feld, bleiben die Spalten unberührt (so laufen Konten vor der Migration weiter) */
  plan?: ReminderPlan;
  /** Sehr wichtig; fehlt das Feld, bleibt die Spalte unberührt (so laufen Konten vor der Migration weiter) */
  important?: boolean;
  /** Dauer der Me-Challenge; `null` nimmt sie weg, fehlt das Feld, bleiben die Spalten unberührt (vor der Migration) */
  challenge?: { days: number; from: string } | null;
  /** Alle Links; fehlt das Feld, bleibt die Spalte `links` unberührt (vor der Migration) */
  links?: string[];
};

type Row = {
  id: string;
  want: string;
  description: string | null;
  per_week: number | null;
  preferred_day?: number | null;
  weekdays: number[] | null;
  at_time: string | null;
  on_date?: string | null;
  until_time?: string | null;
  required?: boolean | null;
  created_at?: string | null;
  place?: string | null;
  phone?: string | null;
  link?: string | null;
  started_challenge_id?: string | null;
  stack_id?: string | null;
  remind_before?: number | null;
  fits_early?: boolean | null;
  suggest?: boolean | null;
  fits_late?: boolean | null;
  duration_min?: number | null;
  duration_max?: number | null;
  daytimes?: string[] | null;
  important?: boolean | null;
  challenge_days?: number | null;
  challenge_from?: string | null;
  links?: { url?: unknown }[] | null;
};

/** Lädt die eigenen Erinnerungen. `null`, wenn etwas schiefgeht. */
export async function loadReminders(): Promise<Reminder[] | null> {
  const { data, error } = await supabase
    .from('reminders')
    .select('*')
    .is('archived_at', null)
    .order('created_at');
  if (error || !data) return null;
  // Einmalige von gestern und früher fallen aus der Liste, außer überfälligen Pflicht-Aufgaben (Maria, 2026-12-22:
  // „Verpasstes bleibt liegen“): Die liegen heute oben, bis sie erledigt, verschoben oder beendet sind.
  const today0 = localDate();
  const today = dayStart();
  const overdue = (r: Row) =>
    isOverdue({ onDate: r.on_date ?? undefined, atTime: r.at_time ?? undefined, untilTime: r.until_time ?? undefined, required: r.required ?? undefined });
  const dated = (data as Row[]).filter((r) => !r.on_date || r.on_date >= today0 || overdue(r));
  // Ohne Datum (Daria, 2026-11-30) und überfällig: erledigt an einem früheren Tag, fällt sie aus der Liste wie eine
  // einmalige von gestern
  const undatedIds = dated.filter((r) => (!r.on_date && !r.per_week && !r.weekdays?.length) || overdue(r)).map((r) => r.id);
  const { data: doneBefore } = undatedIds.length
    ? await supabase.from('reminder_done').select('reminder_id').in('reminder_id', undatedIds).lt('done_at', today.toISOString())
    : { data: [] as { reminder_id: string }[] };
  const finished = new Set(((doneBefore ?? []) as { reminder_id: string }[]).map((d) => d.reminder_id));
  const rows = dated.filter((r) => !finished.has(r.id));
  const since = weekStart();
  const { data: done } = rows.length
    ? await supabase
        .from('reminder_done')
        .select('reminder_id, done_at')
        .in('reminder_id', rows.map((r) => r.id))
        .gte('done_at', since.toISOString())
    : { data: [] as { reminder_id: string; done_at: string }[] };
  const doneRows = (done ?? []) as { reminder_id: string; done_at: string }[];
  // Begonnene Me-Challenges zählen nur, solange sie offen und nicht fertig sind
  const startedIds = rows.map((r) => r.started_challenge_id).filter((x): x is string => !!x);
  const { data: started } = startedIds.length
    ? await supabase.from('challenges').select('id').in('id', startedIds).eq('type', 'before_after').in('status', ['draft', 'open']).is('finished_at', null)
    : { data: [] as { id: string }[] };
  const openStarted = new Set(((started ?? []) as { id: string }[]).map((c) => c.id));
  // Ausgesetzte Tage dieser Woche (Migration 20261127000100). Bei einem Fehler bleibt die Liste leer.
  const { data: skipped } = rows.length
    ? await supabase.from('reminder_skipped').select('reminder_id, day').in('reminder_id', rows.map((r) => r.id)).gte('day', localDate(since))
    : { data: [] as { reminder_id: string; day: string }[] };
  const skippedRows = (skipped ?? []) as { reminder_id: string; day: string }[];
  const postponed = await loadPostponed(rows.filter((r) => !r.on_date && !!r.per_week).map((r) => r.id), today0);
  // Krank, Reise, Besuch dieser Woche: gelten für alle wiederkehrenden auf einmal (breaks.ts)
  const breaks = await loadBreaks(localDate(since), localDate(addDays(6, since)));
  const breakToday = breakOn(breaks, today0);
  return rows.map((r) => {
    const mine = doneRows.filter((d) => d.reminder_id === r.id);
    const mySkips = r.on_date ? [] : skippedRows.filter((d) => d.reminder_id === r.id);
    const recurring = !r.on_date && (!!r.per_week || !!r.weekdays?.length);
    return {
      id: r.id,
      want: r.want,
      description: r.description ?? undefined,
      perWeek: r.per_week ?? undefined,
      preferredDay: r.per_week ? (r.preferred_day ?? undefined) : undefined,
      weekdays: r.weekdays ?? undefined,
      atTime: r.at_time ? r.at_time.slice(0, 5) : undefined,
      onDate: r.on_date ?? undefined,
      untilTime: r.until_time ? r.until_time.slice(0, 5) : undefined,
      required: r.on_date ? r.required !== false : undefined,
      createdAt: r.created_at ?? undefined,
      place: r.place || undefined,
      phone: r.phone || undefined,
      link: r.link || undefined,
      startedChallengeId: r.started_challenge_id && openStarted.has(r.started_challenge_id) ? r.started_challenge_id : undefined,
      doneThisWeek: mine.length,
      doneToday: mine.some((d) => new Date(d.done_at) >= today),
      skippedThisWeek: mySkips.length,
      skippedToday: mySkips.some((d) => d.day === today0),
      breakToday: recurring ? breakToday : undefined,
      breakDaysThisWeek: recurring ? breakDaysInWeek(breaks, since, r.per_week ? undefined : (r.weekdays ?? undefined)) || undefined : undefined,
      postponedToday: !r.on_date && !!r.per_week && postponed[r.id] === today0,
      stackId: r.stack_id ?? undefined,
      remindBefore: r.remind_before ?? undefined,
      fitsEarly: r.fits_early || undefined,
      noSuggest: r.suggest === false || undefined,
      fitsLate: r.fits_late || undefined,
      durationMin: r.duration_min ?? undefined,
      durationMax: r.duration_min && r.duration_max ? r.duration_max : undefined,
      important: r.important || undefined,
      challengeDays: r.challenge_days ?? undefined,
      challengeFrom: r.challenge_days ? (r.challenge_from ?? r.created_at?.slice(0, 10) ?? undefined) : undefined,
      links: linksOf(r),
      daytimes: r.daytimes?.length ? (r.daytimes.filter((d) => (DAYTIMES as string[]).includes(d)) as Daytime[]) : undefined,
    };
  });
}

/**
 * Kalender in Routine (Daria, 2026-11-12): pro Tag, ob Du etwas erledigt hast und ob etwas ausgefallen ist.
 * Ausgefallen: Ein fester Wochentag einer Erinnerung ist vorbei, ohne dass sie an dem Tag erledigt wurde.
 * Zählt erst ab dem Tag, an dem die Erinnerung angelegt wurde, und nur bis sie beendet wurde.
 */
/** `doneBy`/`missedBy`: je Tag die Namen („want“) der Erinnerungen */
/** Vergangener Termin ohne Haken und ohne Antwort (Daria, 2026-11-30) */
export type OpenAppointment = { id: string; day: string; want: string; atTime?: string };

export type RoutineDays = {
  done: Set<string>;
  missed: Set<string>;
  doneBy: Map<string, string[]>;
  missedBy: Map<string, string[]>;
  /** Je Tag die Namen der Erinnerungen, die an dem Tag aufgegeben bzw. abgebrochen wurden (Daria, 2026-11-13) */
  givenUpBy: Map<string, string[]>;
  cancelledBy: Map<string, string[]>;
  /** Abgesagte Termine (Daria, 2026-11-13): wie abgebrochen, nur mit eigenem Wort */
  calledOffBy: Map<string, string[]>;
  /** Je Tag die Namen der ausgesetzten Erinnerungen (Daria, 2026-11-27); sie zählen nicht als verpasst */
  skippedBy: Map<string, string[]>;
  /**
   * Termine, die vorbei sind und weder abgehakt noch abgesagt (Daria, 2026-11-30): Sie gelten als offen, nicht als
   * ausgefallen. Der Kater fragt nach, ob Du da warst. Ein Termin färbt einen Tag nie schraffiert: Wer Termine wegen
   * Krankheit verpasst oder verschiebt, soll im Kalender kein Versagen sehen.
   */
  openBy: Map<string, string[]>;
  /** Dieselben offenen Termine einzeln, für die Frage des Katers */
  open: OpenAppointment[];
  /** Tag des letzten Neustarts (`routine_resets`): Davor fällt nichts mehr aus, Geschafftes bleibt (Daria, 2026-11-30) */
  resetDay?: string;
};

/** Tag des letzten Neustarts. Ohne Tabelle oder Netz keiner. */
export async function loadResetDay(): Promise<string | undefined> {
  const { data, error } = await supabase.from('routine_resets').select('day').order('day', { ascending: false }).limit(1);
  if (error || !data?.length) return undefined;
  return (data as { day: string }[])[0].day;
}
/**
 * Erledigte und ausgesetzte Tage einer Aufgabe in dieser Woche, für die ausgeklappte Karte (Daria, 2026-11-28).
 * Ohne Netz bleiben beide leer, die Karte zeigt dann nur heute.
 */
export async function loadReminderWeek(id: string, now = new Date()): Promise<{ done: Set<string>; skipped: Set<string> }> {
  const from = weekStart(now);
  const to = addDays(7, from);
  const [doneRes, skipRes, breaks] = await Promise.all([
    supabase.from('reminder_done').select('done_at').eq('reminder_id', id).gte('done_at', from.toISOString()).lt('done_at', to.toISOString()),
    supabase.from('reminder_skipped').select('day').eq('reminder_id', id).gte('day', localDate(from)).lt('day', localDate(to)),
    loadBreaks(localDate(from), localDate(addDays(6, from))),
  ]);
  // Krank, Reise, Besuch stehen in der Woche wie ein ausgesetzter Tag: Pause, nicht verpasst
  const breakDays = Array.from({ length: 7 }, (_, i) => localDate(addDays(i, from))).filter((day) => breakOn(breaks, day));
  return {
    done: new Set(((doneRes.data ?? []) as { done_at: string }[]).map((d) => localDate(new Date(d.done_at)))),
    skipped: new Set([...((skipRes.data ?? []) as { day: string }[]).map((d) => d.day), ...breakDays]),
  };
}

export async function loadRoutineDays(from: Date, to: Date, now = new Date()): Promise<RoutineDays> {
  const empty: RoutineDays = { done: new Set(), missed: new Set(), doneBy: new Map(), missedBy: new Map(), givenUpBy: new Map(), cancelledBy: new Map(), calledOffBy: new Map(), skippedBy: new Map(), openBy: new Map(), open: [] };
  const resetDay = await loadResetDay();
  // Vor dem Neustart fällt nichts aus (Daria, 2026-11-30)
  const forgiven = (day: string) => !!resetDay && day < resetDay;
  const { data, error } = await supabase
    .from('reminders')
    .select('id, want, weekdays, created_at, archived_at, on_date, at_time, until_time, required, ended_as');
  if (error || !data?.length) return empty;
  const rows = data as unknown as {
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
  }[];
  const end = addDays(1, dayStart(to));
  const { data: doneRows } = await supabase
    .from('reminder_done')
    .select('reminder_id, done_at')
    .in('reminder_id', rows.map((r) => r.id))
    .gte('done_at', dayStart(from).toISOString())
    .lt('done_at', end.toISOString());
  const done = new Set<string>();
  const doneBy = new Set<string>();
  const wantOf = new Map(rows.map((r) => [r.id, r.want]));
  const byDay = (map: Map<string, string[]>, day: string, want: string | undefined) => {
    if (!want) return;
    const list = map.get(day) ?? [];
    if (!list.includes(want)) map.set(day, [...list, want]);
  };
  const doneNames = new Map<string, string[]>();
  const missedNames = new Map<string, string[]>();
  for (const d of (doneRows ?? []) as { reminder_id: string; done_at: string }[]) {
    const day = localDate(new Date(d.done_at));
    done.add(day);
    doneBy.add(`${d.reminder_id} ${day}`);
    byDay(doneNames, day, wantOf.get(d.reminder_id));
  }
  const { data: skipRows } = await supabase
    .from('reminder_skipped')
    .select('reminder_id, day')
    .in('reminder_id', rows.map((r) => r.id))
    .gte('day', localDate(dayStart(from)))
    .lt('day', localDate(end));
  const skippedBy = new Map<string, string[]>();
  const skippedOn = new Set<string>();
  for (const d of (skipRows ?? []) as { reminder_id: string; day: string }[]) {
    skippedOn.add(`${d.reminder_id} ${d.day}`);
    byDay(skippedBy, d.day, wantOf.get(d.reminder_id));
  }
  const missed = new Set<string>();
  const today = localDate(now);
  // Krank, Reise, Besuch: an diesen Tagen ist kein fester Tag verpasst
  const breaks = await loadBreaks(localDate(dayStart(from)), localDate(end));
  for (const r of rows) {
    if (!r.weekdays?.length) continue;
    const first = localDate(new Date(r.created_at));
    const last = r.archived_at ? localDate(new Date(r.archived_at)) : today;
    for (let d = dayStart(from); d < end; d = addDays(1, d)) {
      const day = localDate(d);
      if (day < first || day >= last || day >= today || forgiven(day) || breakOn(breaks, day)) continue;
      if (r.weekdays.includes(isoWeekday(d)) && !doneBy.has(`${r.id} ${day}`) && !skippedOn.has(`${r.id} ${day}`)) {
        missed.add(day);
        byDay(missedNames, day, r.want);
      }
    }
  }
  // Einmalige Pflicht, an ihrem Tag weder abgehakt noch ausgesetzt noch vorher beendet: ausgefallen wie ein fester
  // Wochentag (2026-11-29, gleiche Regel wie die Rückschau in pastDay.ts). Vorgemerkte (nicht Pflicht) fallen nicht aus.
  // Termine bleiben offen, bis Du sagst, was daraus wurde (Daria, 2026-11-30).
  const openBy = new Map<string, string[]>();
  const open: OpenAppointment[] = [];
  for (const r of rows) {
    const day = r.on_date;
    if (!day || r.weekdays?.length || r.required === false || r.ended_as === 'deleted') continue;
    if (day < localDate(dayStart(from)) || day >= localDate(end) || day >= today) continue;
    if (localDate(new Date(r.created_at)) > day) continue;
    if (r.archived_at && localDate(new Date(r.archived_at)) <= day) continue;
    if (doneBy.has(`${r.id} ${day}`) || skippedOn.has(`${r.id} ${day}`)) continue;
    if (kindOf({ onDate: day, atTime: r.at_time ?? undefined, untilTime: r.until_time ?? undefined }) === 'termin') {
      byDay(openBy, day, r.want);
      open.push({ id: r.id, day, want: r.want, atTime: r.at_time ? r.at_time.slice(0, 5) : undefined });
      continue;
    }
    if (forgiven(day)) continue;
    missed.add(day);
    byDay(missedNames, day, r.want);
  }
  // Aufgegeben und abgebrochen zählen an dem Tag, an dem es passiert ist
  const givenUpBy = new Map<string, string[]>();
  const cancelledBy = new Map<string, string[]>();
  const calledOffBy = new Map<string, string[]>();
  const first = localDate(dayStart(from));
  const last = localDate(dayStart(to));
  for (const r of rows) {
    if (!r.archived_at || !r.ended_as || r.ended_as === 'deleted' || r.ended_as === 'rested' || r.ended_as === 'not_attended') continue;
    const day = localDate(new Date(r.archived_at));
    if (day < first || day > last) continue;
    const event = kindOf({ onDate: r.on_date ?? undefined, atTime: r.at_time ?? undefined, untilTime: r.until_time ?? undefined }) === 'termin';
    byDay(r.ended_as === 'given_up' ? givenUpBy : event ? calledOffBy : cancelledBy, day, r.want);
  }
  return { done, missed, doneBy: doneNames, missedBy: missedNames, givenUpBy, cancelledBy, calledOffBy, skippedBy, openBy, open, resetDay };
}

/**
 * Rückblick auf einen vergangenen Tag (Daria, 2026-11-29): alle eigenen Erinnerungen mit Erledigungen und Aussetzern
 * an dem Tag. Die Auswertung macht `pastDayEntries`. `null`, wenn etwas schiefgeht.
 */
export async function loadPastDay(day: string): Promise<PastEntry[] | null> {
  const { data, error } = await supabase
    .from('reminders')
    .select('id, want, weekdays, created_at, archived_at, on_date, at_time, until_time, required, ended_as');
  if (error || !data) return null;
  const rows = data as PastRow[];
  if (!rows.length) return [];
  const [y, m, d] = day.split('-').map(Number);
  const from = new Date(y, m - 1, d);
  const ids = rows.map((r) => r.id);
  const [doneRes, skipRes, breaks] = await Promise.all([
    supabase.from('reminder_done').select('reminder_id, done_at').in('reminder_id', ids).gte('done_at', from.toISOString()).lt('done_at', addDays(1, from).toISOString()),
    supabase.from('reminder_skipped').select('reminder_id, day').in('reminder_id', ids).eq('day', day),
    loadBreaks(day, day),
  ]);
  if (doneRes.error) return null;
  // Krank, Reise, Besuch: feste Tage stehen an dem Tag als Pause, nicht als verpasst
  const paused = breakOn(breaks, day) ? rows.filter((r) => r.weekdays?.length).map((r) => ({ reminder_id: r.id, day })) : [];
  return pastDayEntries(day, rows, (doneRes.data ?? []) as { reminder_id: string; done_at: string }[], [...((skipRes.data ?? []) as { reminder_id: string; day: string }[]), ...paused]);
}

/** Links aus `links`, sonst der eine aus `link` (alte App-Fassungen schreiben nur ihn) */
function linksOf(r: Pick<Row, 'links' | 'link'>): string[] | undefined {
  const list = Array.isArray(r.links) ? r.links.map((l) => (typeof l?.url === 'string' ? l.url : '')).filter(Boolean) : [];
  if (list.length) return list;
  return r.link ? [r.link] : undefined;
}

/** Me-Challenge und Links nur, wenn das Formular sie angibt; der erste Link steht auch in `link` für alte Fassungen */
const challengeOf = (input: Pick<ReminderInput, 'challenge' | 'links'>) => {
  const links = input.links?.map((l) => l.trim()).filter(Boolean).map(normalizeLink);
  return {
    ...(input.challenge === undefined ? {} : { challenge_days: input.challenge?.days ?? null, challenge_from: input.challenge?.from ?? null }),
    ...(links === undefined ? {} : { links: links.length ? links.slice(0, 10).map((url) => ({ url })) : null, link: links[0] ?? null }),
  };
};

/** Ort, Telefon und Link als Spalten; leer bleibt leer */
const extrasOf = (input: Pick<ReminderInput, 'place' | 'phone' | 'link'>) => ({
  place: input.place?.trim() || null,
  phone: input.phone?.trim() || null,
  link: input.link?.trim() ? normalizeLink(input.link) : null,
});

/** Legt die Erinnerung an; ihre id, damit Zugehöriges (Fahrzeit) gleich daran hängen kann, sonst `null` */
export async function createReminder(input: ReminderInput): Promise<string | null> {
  const base = { want: input.want.trim(), description: input.description?.trim() || null };
  const { data, error } = await supabase
    .from('reminders')
    .insert({ ...rowOf(input, base), ...extrasOf(input), ...stackOf(input), ...remindOf(input), ...planOf(input), ...(input.important === undefined ? {} : { important: input.important }), ...challengeOf(input) })
    .select('id')
    .single();
  return error || !data ? null : (data as { id: string }).id;
}

/** Spalte `remind_before` nur, wenn das Formular das Feld gezeigt hat */
const remindOf = (input: Pick<ReminderInput, 'remindBefore'>) =>
  input.remindBefore === undefined ? {} : { remind_before: input.remindBefore };

/** Spalten für Dauer und Tageszeit nur, wenn das Formular etwas angibt oder vorher etwas stand */
const planOf = ({ plan }: Pick<ReminderInput, 'plan'>) =>
  plan === undefined
    ? {}
    : {
        duration_min: plan.durationMin,
        duration_max: plan.durationMin !== null && plan.durationMax !== null && plan.durationMax > plan.durationMin ? plan.durationMax : null,
        daytimes: plan.daytimes.length ? DAYTIMES.filter((d) => plan.daytimes.includes(d)) : null,
      };

/** Spalte `stack_id` nur, wenn das Formular Stapel kennt; sonst bleibt der Stapel, wie er ist */
const stackOf = (input: Pick<ReminderInput, 'stackId'>) => (input.stackId === undefined ? {} : { stack_id: input.stackId });

function rowOf(input: ReminderInput, base: { want: string; description: string | null }) {
  // Ohne Datum: keine Art gesetzt, keine Uhrzeit (Constraint `reminders_ohne_datum_ohne_zeit`)
  if (input.undated) return { ...base, on_date: null, at_time: null, until_time: null, required: true };
  return (
    input.onDate
      ? {
          ...base,
          on_date: input.onDate,
          at_time: input.atTime ?? null,
          until_time: input.untilTime ?? null,
          required: input.required ?? true,
        }
      : {
          ...base,
          per_week: input.weekdays?.length ? null : input.perWeek ?? 1,
          preferred_day: input.weekdays?.length ? null : input.preferredDay ?? null,
          weekdays: input.weekdays?.length ? [...input.weekdays].sort() : null,
          at_time: input.weekdays?.length && input.atTime ? input.atTime : null,
          until_time: input.weekdays?.length && input.untilTime ? input.untilTime : null,
        }
  );
}

/**
 * Erinnerung ganz neu einstellen (Daria, 2026-11-16: „Hier fehlen noch Felder“): Bearbeiten nutzt das Formular von
 * „Neue Erinnerung“, die Art darf wechseln (einmal, x-mal pro Woche, feste Tage). Felder der anderen Arten werden
 * geleert, damit genau eine Art gesetzt ist (Constraint `reminders_art`).
 */
export async function replaceReminder(id: string, input: ReminderInput): Promise<boolean> {
  const base = { want: input.want.trim(), description: input.description?.trim() || null };
  const empty = { per_week: null, preferred_day: null, weekdays: null, on_date: null, at_time: null, until_time: null };
  const { error } = await supabase
    .from('reminders')
    .update({ ...empty, ...rowOf(input, base), ...extrasOf(input), ...stackOf(input), ...remindOf(input), ...planOf(input), ...(input.important === undefined ? {} : { important: input.important }), ...challengeOf(input) })
    .eq('id', id);
  return !error;
}

/**
 * Wie eine Erinnerung endet (Daria, 2026-11-13): aufgegeben („Give up“) oder abgebrochen („Cancel this“).
 * Erledigt steht in `reminder_done`. Alle drei zählen im Kalender der Routine.
 * Gelöscht (Daria, 2026-11-13): verschwindet aus der Liste, zählt nicht; Erledigtes bleibt.
 */
export type ReminderEnd = 'given_up' | 'cancelled' | 'deleted' | 'rested' | 'not_attended';

/**
 * Neu anfangen (Daria, 2026-11-30): Der Tag des Neustarts kommt in `routine_resets`, davor fällt nichts mehr aus.
 * Vorhaben in `rest` ruhen (`ended_as = 'rested'`): Sie verschwinden aus dem Tag, ohne als aufgegeben oder
 * abgebrochen zu zählen, und lassen sich beim nächsten Neustart wieder aufnehmen. Vorhaben in `wake` kommen zurück.
 */
export async function resetRoutine(rest: string[], wake: string[]): Promise<boolean> {
  const { error } = await supabase.from('routine_resets').insert({ day: localDate() });
  if (error) return false;
  const now = new Date().toISOString();
  const results = await Promise.all([
    ...rest.map((id) => supabase.from('reminders').update({ archived_at: now, ended_as: 'rested' }).eq('id', id)),
    ...wake.map((id) => supabase.from('reminders').update({ archived_at: null, ended_as: null }).eq('id', id)),
  ]);
  return results.every((r) => !r.error);
}

/** Ruhende Vorhaben, zum Wiederaufnehmen beim Neustart */
export async function loadResting(): Promise<{ id: string; want: string; perWeek?: number; weekdays?: number[]; atTime?: string }[]> {
  const { data, error } = await supabase.from('reminders').select('id, want, per_week, weekdays, at_time').eq('ended_as', 'rested').order('created_at');
  if (error || !data) return [];
  return (data as { id: string; want: string; per_week: number | null; weekdays: number[] | null; at_time: string | null }[]).map((r) => ({
    id: r.id,
    want: r.want,
    perWeek: r.per_week ?? undefined,
    weekdays: r.weekdays ?? undefined,
    atTime: r.at_time ? r.at_time.slice(0, 5) : undefined,
  }));
}

/**
 * Endgültig löschen (Daria, 2026-11-30: „Completely Delete, No entry in and Statistik“): Die Erinnerung verschwindet ganz,
 * mit ihren Erledigungen und ausgesetzten Tagen (`on delete cascade`). Kein Eintrag im Kalender, nichts in der Statistik.
 * Posts, die beim Erledigen entstanden sind, bleiben. Anders als `archiveReminder` nicht rückgängig zu machen.
 */
export async function eraseReminder(id: string): Promise<boolean> {
  const { error } = await supabase.from('reminders').delete().eq('id', id);
  return !error;
}

/** Erinnerung beenden: Sie verschwindet aus der Liste, Erledigungen bleiben erhalten. `how` steht in `ended_as`. */
export async function archiveReminder(id: string, how: ReminderEnd = 'cancelled'): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ archived_at: new Date().toISOString(), ended_as: how }).eq('id', id);
  return !error;
}

/** Eine beendete Erinnerung im Papierkorb (Daria, 2026-11-30: „Wo sind die aufgegebenen Karten … Button mit nem Eimer“) */
export type EndedReminder = {
  id: string;
  want: string;
  /** Wie im Kalender gezählt: aufgegeben, abgebrochen oder (Termin) abgesagt */
  how: 'aufgegeben' | 'abgebrochen' | 'abgesagt';
  /** Tag, an dem sie beendet wurde */
  endedOn: string;
  /** Einmaliger Termin oder Aufgabe, deren Tag vorbei ist: lässt sich nicht mehr sinnvoll zurückholen */
  over: boolean;
};

/** Aufgegebene, abgebrochene und abgesagte Erinnerungen, die neuesten zuerst. `null`, wenn etwas schiefgeht. */
export async function loadEnded(): Promise<EndedReminder[] | null> {
  const { data, error } = await supabase
    .from('reminders')
    .select('id, want, archived_at, ended_as, on_date, at_time, until_time')
    .not('archived_at', 'is', null)
    .in('ended_as', ['given_up', 'cancelled'])
    .order('archived_at', { ascending: false })
    .limit(200);
  if (error || !data) return null;
  const today = localDate(new Date());
  type Row = { id: string; want: string; archived_at: string; ended_as: string; on_date: string | null; at_time: string | null; until_time: string | null };
  return (data as Row[]).map((r) => {
    const termin = kindOf({ onDate: r.on_date ?? undefined, atTime: r.at_time ?? undefined, untilTime: r.until_time ?? undefined }) === 'termin';
    return {
      id: r.id,
      want: r.want,
      how: r.ended_as === 'given_up' ? 'aufgegeben' : termin ? 'abgesagt' : 'abgebrochen',
      endedOn: localDate(new Date(r.archived_at)),
      over: !!r.on_date && r.on_date < today,
    };
  });
}

/** Aus dem Papierkorb zurückholen: Die Erinnerung läuft weiter, als wäre sie nie beendet worden */
export async function restoreReminder(id: string): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ archived_at: null, ended_as: null }).eq('id', id);
  return !error;
}

/**
 * Einmal aussetzen (Daria, 2026-11-27, „Skip one“): heute zählt weder als erledigt noch als verpasst. Bei „x-mal pro
 * Woche“ sinkt das Wochenziel dieser Woche um eins. Die Karte bietet es nur an, wenn `canSkip` stimmt.
 */
export async function skipReminderToday(id: string): Promise<boolean> {
  const { error } = await supabase.from('reminder_skipped').insert({ reminder_id: id, day: localDate() });
  return !error;
}

/** Aussetzen von heute zurücknehmen; ohne Rückfrage, wie der Haken */
export async function undoReminderSkip(id: string): Promise<boolean> {
  const { error } = await supabase.from('reminder_skipped').delete().eq('reminder_id', id).eq('day', localDate());
  return !error;
}

/**
 * Antworten auf die Fragen des Katers (Daria, 2026-11-30). Ein vergangener Termin ohne Haken bleibt offen, bis Du sagst,
 * was daraus wurde:
 * - „War da“: erledigt an seinem Tag, zur Uhrzeit des Termins (sonst mittags).
 * - „Hat nicht geklappt“: endet an seinem Tag als `not_attended`. Er zählt weder als ausgefallen noch als abgesagt.
 */
export async function attendAppointment(a: OpenAppointment): Promise<boolean> {
  const at = new Date(`${a.day}T${a.atTime ?? '12:00'}:00`);
  const { error } = await supabase.from('reminder_done').insert({ reminder_id: a.id, done_at: at.toISOString() });
  return !error;
}
export async function missAppointment(a: OpenAppointment): Promise<boolean> {
  const at = new Date(`${a.day}T12:00:00`);
  const { error } = await supabase.from('reminders').update({ archived_at: at.toISOString(), ended_as: 'not_attended' }).eq('id', a.id);
  return !error;
}

/**
 * Termin von heute absagen, aus der Frage des Katers nach „Geht so“ oder „Bin krank“: Ein einmaliger Termin endet wie
 * mit „Absagen“ auf der Karte, ein wiederkehrender setzt nur heute aus.
 */
export function callOffToday(r: Reminder): Promise<boolean> {
  return r.onDate ? archiveReminder(r.id, 'cancelled') : skipReminderToday(r.id);
}

/**
 * Befinden des Tages (Daria, 2026-11-30: „die Angabe gern auch in der Statistik speichern“), eine Antwort je Tag in
 * `routine_moods`, dazu die Antworten auf die Fragen danach (`answers`). Nur Du liest und schreibst sie.
 */
export type Mood = 'exzellent' | 'gut' | 'geht-so' | 'krank';
export async function saveCheckIn(day: string, mood: Mood, answers: string[]): Promise<boolean> {
  const { error } = await supabase.from('routine_moods').upsert({ day, mood, answers }, { onConflict: 'user_id,day' });
  return !error;
}
/** Befinden und Antworten eines Tages; `undefined`, wenn der Server nicht antwortet */
export async function loadCheckIn(day: string): Promise<{ mood: Mood; answers: string[] } | null | undefined> {
  const { data, error } = await supabase.from('routine_moods').select('mood, answers').eq('day', day).maybeSingle();
  if (error) return undefined;
  const row = data as { mood: Mood; answers: string[] | null } | null;
  return row ? { mood: row.mood, answers: row.answers ?? [] } : null;
}

/**
 * Auf morgen schieben (Daria, 2026-11-29). Baut auf „Später“ auf, reicht aber bis morgen:
 * - Einmalige Aufgabe von heute: Der Tag wird morgen, für alle Geräte. Uhrzeit und Frist bleiben.
 * - „x-mal pro Woche“: Heute ruht sie, ohne dass das Wochenziel sinkt; morgen ist sie wieder offen. Seit 2026-12-28
 *   steht das in `reminder_postponed` (Migration 20261229000200), damit KiezCoins und der Kalender auf allen Geräten
 *   dasselbe zeigen. Der Gerätespeicher läuft weiter mit: ältere Versionen lesen nur ihn, und ohne Tabelle oder Netz
 *   bleibt es wie bisher auf diesem Gerät.
 * Die Karte bietet es nur an, wenn `canPostpone` stimmt.
 */
const POSTPONED_KEY = 'routine-auf-morgen';
async function loadPostponedLocal(): Promise<Record<string, string>> {
  try {
    const v = await AsyncStorage.getItem(POSTPONED_KEY);
    return v ? (JSON.parse(v) as Record<string, string>) : {};
  } catch {
    return {};
  }
}
/** Heute ruhende „x-mal pro Woche“ (`ids`), aus Datenbank und Gerät zusammen; nur der Tag `today` zählt */
async function loadPostponed(ids: string[], today: string): Promise<Record<string, string>> {
  const local = Object.fromEntries(Object.entries(await loadPostponedLocal()).filter(([id, d]) => d === today && ids.includes(id)));
  if (!ids.length) return local;
  const { data, error } = await supabase.from('reminder_postponed').select('reminder_id').in('reminder_id', ids).eq('day', today);
  if (error || !data) return local;
  const server = Object.fromEntries((data as { reminder_id: string }[]).map((d) => [d.reminder_id, today]));
  // Was nur auf diesem Gerät liegt (vor der Migration geschoben), einmal nachtragen
  const missing = Object.keys(local).filter((id) => !server[id]);
  if (missing.length)
    supabase
      .from('reminder_postponed')
      .upsert(missing.map((reminder_id) => ({ reminder_id, day: today })), { onConflict: 'reminder_id,day', ignoreDuplicates: true })
      .then(({ error: failed }) => (failed ? undefined : Promise.all(missing.map((id) => savePostponedLocal(id, null)))), () => undefined);
  return { ...local, ...server };
}
/** Tabelle gibt es (noch) nicht: Migration nicht eingespielt */
const noTable = (e: { code?: string } | null) => e?.code === '42P01' || e?.code === 'PGRST205';
async function savePostponedLocal(id: string, day: string | null): Promise<boolean> {
  try {
    const today = localDate();
    // Nur heutige Einträge behalten, ältere haben sich erledigt
    const all = Object.fromEntries(Object.entries(await loadPostponedLocal()).filter(([, d]) => d === today));
    if (day) all[id] = day;
    else delete all[id];
    await AsyncStorage.setItem(POSTPONED_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
/**
 * Schreibt in die Datenbank. Nur wenn das scheitert (keine Tabelle, kein Netz), merkt sich das Gerät den Tag. So heißt
 * ein Eintrag im Gerätespeicher immer „noch nicht in der Datenbank“, und „Zurück auf heute“ auf einem anderen Gerät
 * wird nicht von hier aus wieder überschrieben.
 */
async function savePostponed(id: string, day: string | null): Promise<boolean> {
  const today = localDate();
  const { error } = day
    ? await supabase.from('reminder_postponed').upsert({ reminder_id: id, day }, { onConflict: 'reminder_id,day', ignoreDuplicates: true })
    : await supabase.from('reminder_postponed').delete().eq('reminder_id', id).eq('day', today);
  if (!error) {
    await savePostponedLocal(id, null);
    return true;
  }
  const local = await savePostponedLocal(id, day);
  // Zurück auf heute, aber die Datenbank war nicht zu erreichen: Die Zeile dort bliebe, also nicht als geklappt melden.
  // Fehlt die Tabelle noch (Migration nicht eingespielt), gilt wie bisher nur das Gerät.
  return day || noTable(error) ? local : false;
}
export async function postponeReminder(r: Reminder): Promise<boolean> {
  if (r.onDate) {
    const { error } = await supabase.from('reminders').update({ on_date: localDate(addDays(1)) }).eq('id', r.id);
    return !error;
  }
  return savePostponed(r.id, localDate());
}
/** „Rückgängig“ nach „Auf morgen“ an einer Aufgabe mit Datum: zurück auf ihren alten Tag (Auswahl am Desktop, 2026-12-30) */
export async function setReminderDate(id: string, onDate: string): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ on_date: onDate }).eq('id', id);
  return !error;
}
/** Zurück auf heute, ohne Rückfrage wie der Haken. Nur für „x-mal pro Woche“; eine einmalige steht dann morgen im Kalender. */
export const undoPostpone = (id: string) => savePostponed(id, null);

/** Hakt die Erinnerung für jetzt ab. Gibt die id der Erledigung zurück, `null` bei Fehlern. */
export async function markReminderDone(id: string): Promise<string | null> {
  const { data, error } = await supabase.from('reminder_done').insert({ reminder_id: id }).select('id').single();
  return error || !data ? null : (data as { id: string }).id;
}

/**
 * Haken von heute zurücknehmen (Daria, 2026-11-18, „Untick“): löscht die jüngste Erledigung von heute. Die Woche zählt
 * dann einen weniger, im Kalender verschwindet der Haken. Ein Post, der dabei entstanden ist, bleibt stehen.
 */
export async function undoReminderDone(id: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('reminder_done')
    .select('id')
    .eq('reminder_id', id)
    .gte('done_at', dayStart().toISOString())
    .order('done_at', { ascending: false })
    .limit(1);
  const row = (data as { id: string }[] | null)?.[0];
  if (error || !row) return false;
  const { error: gone } = await supabase.from('reminder_done').delete().eq('id', row.id);
  return !gone;
}

/**
 * Posten nach dem Erledigen (Daria, 2026-11-10): Das Erstellen-Blatt öffnet sich mit Titel und Beschreibung als
 * Me-Challenge. Der nächste Post, der daraus entsteht, bekommt die Markierung und hängt an der Erledigung.
 * Schließt das Blatt ohne Post, verfällt der Auftrag (`clearRoutinePost`).
 */
/**
 * `doneId`: nach dem Erledigen, der Post hängt an der Erledigung. `startReminderId`: „Starten (mit Post)“
 * (Daria, 2026-11-16), die Erinnerung merkt sich die Me-Challenge für „Fertig – mit Post“.
 */
export type RoutinePost = { doneId?: string; startReminderId?: string; label: string; title: string; text: string };
let pendingPost: RoutinePost | null = null;
export const setRoutinePost = (post: RoutinePost) => {
  pendingPost = post;
};
export const peekRoutinePost = () => pendingPost;
export const clearRoutinePost = () => {
  pendingPost = null;
};
/** Nach dem Posten: Markierung setzen und Erledigung verknüpfen. Fehler bleiben still, der Post steht ja. */
export async function attachRoutinePost(challengeId: string): Promise<void> {
  const post = pendingPost;
  pendingPost = null;
  if (!post) return;
  if (post.startReminderId) {
    await supabase
      .from('reminders')
      .update({ started_challenge_id: challengeId })
      .eq('id', post.startReminderId)
      .then(() => undefined, () => undefined);
    return;
  }
  if (!post.doneId) return;
  await linkRoutinePost(post.doneId, challengeId, post.label);
}

/** Erledigung mit dem Post verknüpfen und die Markierung setzen. Fehler bleiben still, der Post steht ja. */
export const linkRoutinePost = (doneId: string, challengeId: string, label: string) =>
  supabase
    .rpc('link_routine_post', { p_done_id: doneId, p_challenge_id: challengeId, p_label: label })
    .then(() => undefined, () => undefined);

/** „Fertig – mit Post“: Erledigung an die begonnene Me-Challenge hängen und die Erinnerung davon lösen */
export async function finishStartedPost(r: Reminder, doneId: string): Promise<void> {
  if (!r.startedChallengeId) return;
  await linkRoutinePost(doneId, r.startedChallengeId, routineLabel(r));
  await supabase
    .from('reminders')
    .update({ started_challenge_id: null })
    .eq('id', r.id)
    .then(() => undefined, () => undefined);
}

// Kater-Hinweise in der App: zwischen 8 und 20 Uhr, höchstens dreimal am Tag, mit mindestens 3 Stunden Abstand
const NUDGE_KEY = 'routine-nudges';
const NUDGE_FROM = 8;
const NUDGE_TO = 20;
const NUDGE_MAX = 3;
const NUDGE_GAP_MS = 3 * 60 * 60 * 1000;

/** true, wenn der Kater sich jetzt melden darf; merkt sich den Zeitpunkt, wenn `take` gesetzt ist */
export async function nudgeAllowed(take: boolean, now = new Date()): Promise<boolean> {
  const hour = now.getHours();
  if (hour < NUDGE_FROM || hour >= NUDGE_TO) return false;
  let times: number[] = [];
  try {
    times = JSON.parse((await AsyncStorage.getItem(NUDGE_KEY)) ?? '[]');
  } catch {
    times = [];
  }
  const today = dayStart(now).getTime();
  times = times.filter((t) => t >= today);
  if (times.length >= NUDGE_MAX) return false;
  if (times.length && now.getTime() - times[times.length - 1] < NUDGE_GAP_MS) return false;
  if (take) await AsyncStorage.setItem(NUDGE_KEY, JSON.stringify([...times, now.getTime()])).catch(() => {});
  return true;
}


/**
 * „Passt auch früh“ und „Passt auch spät“ (Blatt M) einzeln speichern. Getrennt vom Formular, damit Anlegen und Ändern
 * auch ohne die Migration 20261229000500 weiter gehen; ohne sie meldet nur dieser Schalter einen Fehler.
 */
export async function saveFits(id: string, fits: { early?: boolean; late?: boolean }): Promise<boolean> {
  const row: Record<string, boolean> = {};
  if (fits.early !== undefined) row.fits_early = fits.early;
  if (fits.late !== undefined) row.fits_late = fits.late;
  const { error } = await supabase.from('reminders').update(row).eq('id', id);
  return !error;
}

/**
 * Am Desktop verschoben oder eingeplant (Blatt F: „Am Desktop … drei Linien zum Verschieben“): einmaliger Eintrag an
 * einen Tag und eine Uhrzeit. Eine Aufgabe ohne Uhrzeit bekommt damit Tag und Uhrzeit, ein Ende bleibt so lang wie vorher.
 */
export async function moveReminder(id: string, onDate: string, atTime: string, untilTime: string | null): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ on_date: onDate, at_time: atTime, until_time: untilTime }).eq('id', id);
  return !error;
}

/**
 * Tag und Uhrzeit zurück auf den Stand davor, z. B. „Rückgängig“ nach dem Verschieben per Sprache im Kalender (Maria
 * Arkadieff, 2026-12-29). Anders als `moveReminder` darf alles leer sein: Eine Aufgabe ohne Uhrzeit bleibt ohne.
 */
export async function restoreReminderWhen(id: string, onDate: string | null, atTime: string | null, untilTime: string | null): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ on_date: onDate, at_time: atTime, until_time: untilTime }).eq('id', id);
  return !error;
}

/**
 * Haken der letzten `days` Tage je Erinnerung, für passende Zeiten (Blatt I). Nur Zeitpunkte, keine Titel; gezählt
 * wird auf dem Gerät. Ein Fehler gibt eine leere Liste: Dann schlägt der Kalender nur freie Lücken vor.
 */
export async function loadDoneTimes(ids: string[], days = 90, now = new Date()): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!ids.length) return out;
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const { data, error } = await supabase.from('reminder_done').select('reminder_id, done_at').in('reminder_id', ids).gte('done_at', since).limit(5000);
  if (error || !data) return out;
  for (const d of data as { reminder_id: string; done_at: string }[]) out.set(d.reminder_id, [...(out.get(d.reminder_id) ?? []), d.done_at]);
  return out;
}

/** Vorschläge für eine Erinnerung ein- oder ausschalten (Blatt I, Migration 20261229002000_kalender_entwuerfe) */
export async function saveSuggest(id: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ suggest: on }).eq('id', id);
  return !error;
}

/**
 * Schalter „Passende Zeiten vorschlagen“ des Kontos (Blatt I), in `profile_settings.suggest_times`. Ohne Zeile, ohne
 * Spalte oder ohne Netz an: Kein Schalter ist von sich aus aus.
 */
export async function loadSuggestTimes(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('profile_settings').select('suggest_times').eq('user_id', userId).maybeSingle();
  if (error || !data) return true;
  return (data as { suggest_times?: boolean | null }).suggest_times !== false;
}
export async function saveSuggestTimes(userId: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('profile_settings').update({ suggest_times: on }).eq('user_id', userId);
  return !error;
}
