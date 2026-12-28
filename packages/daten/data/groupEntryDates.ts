// Reine Logik der gemeinsamen Kalender (Maria Arkadieff, 2026-12-28, Migration 20261228000200_gemeinsame_kalender),
// ohne Speicher und Netz. Getestet in tests/groupEntryDates.test.ts.
import { isoWeekday } from '@kiezcoins/daten/data/reminderDates';

export type GroupAnswer = 'open' | 'yes' | 'no';

/** Wer bei einem gemeinsamen Eintrag dabei ist („Wer ist dabei“) */
export type GroupPerson = { userId: string; name: string; answer: GroupAnswer };

/** Eintrag eines gemeinsamen Kalenders. Er gehört der Gruppe, nicht einer Person. */
export type GroupEntry = {
  id: string;
  groupId: string;
  groupName: string;
  /** Wer ihn eingetragen hat; fehlt nach Austritt oder gelöschtem Konto („früheres Mitglied“) */
  createdBy?: string;
  createdByName?: string;
  createdAt: string;
  want: string;
  description?: string;
  /** 1 = Montag … 7 = Sonntag */
  weekdays?: number[];
  onDate?: string;
  atTime?: string;
  untilTime?: string;
  place?: string;
  phone?: string;
  link?: string;
  remindBefore?: number;
  people: GroupPerson[];
  /** Erledigt an diesen Tagen („JJJJ-MM-TT“), mit dem Namen der Person, die es war */
  done: { day: string; name?: string }[];
};

/** Einmalig an einem Tag, an festen Wochentagen oder ohne Tag */
export const occursOn = (e: Pick<GroupEntry, 'onDate' | 'weekdays'>, day: string): boolean => {
  if (e.onDate) return e.onDate === day;
  if (!e.weekdays?.length) return false;
  const [y, m, d] = day.split('-').map(Number);
  return e.weekdays.includes(isoWeekday(new Date(y, m - 1, d)));
};

/** Ohne Tag und ohne Wochentage: liegt heute, bis jemand es erledigt hat (wie eigene Aufgaben ohne Datum) */
export const isUndatedEntry = (e: Pick<GroupEntry, 'onDate' | 'weekdays'>) => !e.onDate && !e.weekdays?.length;

/** Termin („um 19:30“) oder Aufgabe (ohne Uhrzeit, „bis 18:00“), wie `kindOf` bei eigenen Erinnerungen */
export const entryKind = (e: Pick<GroupEntry, 'atTime' | 'untilTime'>): 'termin' | 'aufgabe' => (e.atTime && !e.untilTime ? 'termin' : 'aufgabe');

/** Erledigt an diesem Tag; einmalige und solche ohne Tag zählen einmal für immer */
export const doneOn = (e: Pick<GroupEntry, 'onDate' | 'weekdays' | 'done'>, day: string) =>
  e.weekdays?.length && !e.onDate ? e.done.some((d) => d.day === day) : e.done.length > 0;

/** Wer erledigt hat, für „Erledigt von Tom“ */
export const doneBy = (e: Pick<GroupEntry, 'onDate' | 'weekdays' | 'done'>, day: string) =>
  (e.weekdays?.length && !e.onDate ? e.done.find((d) => d.day === day) : e.done[0])?.name;

/** Meine Antwort, `undefined`, wenn ich nicht dabei bin */
export const answerOf = (e: Pick<GroupEntry, 'people'>, me: string | undefined): GroupAnswer | undefined =>
  me ? e.people.find((p) => p.userId === me)?.answer : undefined;

/**
 * Betrifft mich: Ohne „Wer ist dabei“ betrifft ein Eintrag alle in der Gruppe (Entscheidung 4 im Plan). Mit Personen
 * nur die, die dabei sind und nicht abgesagt haben. Das gilt auch für die Mitteilungen in der Datenbank
 * (`group_entries_open_on`).
 */
export const concernsMe = (e: Pick<GroupEntry, 'people'>, me: string | undefined) =>
  !e.people.length || e.people.some((p) => p.userId === me && p.answer !== 'no');

/** Wer zugesagt hat zuerst, dann offen, dann abgesagt; ich zuletzt in meiner Gruppe */
export const peopleInOrder = (people: GroupPerson[], me?: string) => {
  const rank = { yes: 0, open: 1, no: 2 } as const;
  return [...people].sort((a, b) => rank[a.answer] - rank[b.answer] || Number(a.userId === me) - Number(b.userId === me) || a.name.localeCompare(b.name));
};

/** Freigegebener Kalender einer anderen Person: nur Zeit (Stufe „Nur, wann Du Zeit hast“) oder mit Titel */
export type BusySlot = { groupId: string; userId: string; name: string; day: string; starts: string; ends: string; title?: string };

/** Was die Gruppe von meinem Kalender sieht. `none`: nichts (keine Zeile in calendar_shares). */
export type ShareLevel = 'none' | 'busy' | 'titles';

/**
 * Freie Zeit anderer zusammenfassen: Überlappende und direkt anschließende Termine einer Person werden ein Block
 * („Tom hat keine Zeit, 9:00 bis 14:00“). Mit Titeln bleibt jeder Termin einzeln, damit kein Titel verloren geht.
 */
export function mergeBusy(slots: BusySlot[]): BusySlot[] {
  const out: BusySlot[] = [];
  const sorted = [...slots].sort((a, b) => a.userId.localeCompare(b.userId) || a.day.localeCompare(b.day) || a.starts.localeCompare(b.starts));
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && !s.title && !last.title && last.userId === s.userId && last.day === s.day && s.starts <= last.ends) {
      if (s.ends > last.ends) last.ends = s.ends;
      continue;
    }
    out.push({ ...s });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.starts.localeCompare(b.starts) || a.name.localeCompare(b.name));
}
