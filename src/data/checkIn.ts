// Reine Logik zu „Neu anfangen“ und zur Frage des Katers (Daria, 2026-11-30), ohne Speicher und Netz.
// Getestet in tests/checkIn.test.ts.
import { dueToday, isOnce, kindOf } from '@kiezcoins/daten/data/reminderDates';
import type { Mood, Reminder } from '@kiezcoins/daten/data/reminders';

/**
 * Wie der Kater den Stand seit dem letzten Neustart bewertet (Daria, 2026-11-30: „nicht schlecht, wow, stark oder
 * naja“). Gezählt werden Tage, an denen etwas anstand: ganz geschafft zählt voll, teilweise halb. Ein Vergleich mit
 * anderen und mit Schlaf und Freizeit braucht eine KI und Daten, die es noch nicht gibt.
 */
export type Rating = 'stark' | 'wow' | 'nichtSchlecht' | 'naja';
export function ratingOf(all: number, partial: number, missed: number): Rating {
  const total = all + partial + missed;
  if (!total) return 'naja';
  const share = (all + partial / 2) / total;
  if (share >= 0.85) return 'stark';
  if (share >= 0.65) return 'wow';
  if (share >= 0.4) return 'nichtSchlecht';
  return 'naja';
}

/**
 * „Bin krank“: Alles, was heute ansteht und kein Termin ist, ruht heute. Das zählt nicht als ausgefallen und geht auch
 * über das eine Aussetzen pro Woche hinaus. Einmalige Aufgaben wandern auf morgen, alle anderen setzen aus. Nach den
 * Terminen fragt der Kater einzeln (`termine`, Daria, 2026-11-30: „ob die Person Termine durchziehen oder absagen will“).
 */
export function sickPlan(list: Reminder[], now = new Date()): { skip: Reminder[]; postpone: Reminder[]; termine: Reminder[] } {
  const due = list.filter((r) => dueToday(r, now));
  const tasks = due.filter((r) => kindOf(r) !== 'termin');
  return {
    // Ohne Datum lässt sich weder aussetzen noch schieben (Daria, 2026-11-30)
    skip: tasks.filter((r) => !isOnce(r)),
    postpone: tasks.filter((r) => !!r.onDate),
    termine: due.filter((r) => kindOf(r) === 'termin'),
  };
}

/**
 * „Geht so“ (Daria, 2026-11-30: „Alles zu verschieben ist doof“, „,Geht so‘ ist kein Krankenhausaufenthalt“): Der
 * Kater verschiebt nichts. Er nennt die Vorhaben, die heute noch anstehen, ohne Termine; nach denen fragt er einzeln.
 */
export function easyPlan(list: Reminder[], now = new Date()): Reminder[] {
  return list.filter((r) => dueToday(r, now) && kindOf(r) !== 'termin');
}

/**
 * Was am Tag schon beantwortet ist: das Befinden und die Fragen danach (Termine, „Okay“ zu den Vorhaben). Es steht auf
 * dem Gerät und in `routine_moods`, damit eine beantwortete Frage auch nach Neuladen und auf anderen Geräten nicht
 * wieder kommt (Daria, 2026-11-30: „Wenn ich heut schon geantwortet hab dann ist es doof wenn die Frage da noch hängt“).
 */
export type CheckInDay = { day: string; mood: Mood | null; answers: string[] };
export type SavedCheckIn = { mood: Mood; answers: string[] };

/**
 * Stand des Geräts und des Servers zusammenführen. `server` ist `undefined`, wenn er nicht erreichbar war, und `null`,
 * wenn heute noch nichts gespeichert ist. Das Befinden vom Server gilt vor dem des Geräts, Antworten zählen von beiden.
 * `push` heißt: Das Gerät weiß mehr als der Server, etwa weil das Speichern ohne Netz fehlschlug. Dann holt das
 * nächste Laden es nach.
 */
export function mergeCheckIn(local: CheckInDay | null, server: SavedCheckIn | null | undefined, today: string): { day: CheckInDay; push: boolean } {
  const mine = local?.day === today ? local : null;
  const mood = server?.mood ?? mine?.mood ?? null;
  const answers = [...new Set([...(server?.answers ?? []), ...(mine?.answers ?? [])])];
  const push = server !== undefined && mood !== null && (!server || answers.length > server.answers.length);
  return { day: { day: today, mood, answers }, push };
}
