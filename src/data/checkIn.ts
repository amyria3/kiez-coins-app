// Reine Logik zu „Neu anfangen“ und zur Frage des Katers (Daria, 2026-11-30), ohne Speicher und Netz.
// Getestet in tests/checkIn.test.ts.
import { dueToday, kindOf } from './reminderDates';
import type { Reminder } from './reminders';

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
    skip: tasks.filter((r) => !r.onDate),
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
