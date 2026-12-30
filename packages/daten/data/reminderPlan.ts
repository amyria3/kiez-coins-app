// Geschätzte Dauer (Blatt I, Maria Arkadieff, 2026-12-29). Ohne Speicher, Netz und Texte (tests/planFields.test.ts).
import type { ReminderPlan } from './reminders';

/**
 * Mindestdauer zu einer Höchstdauer (Maria Arkadieff, 2026-12-29: „wenn ich … als Maximum 30 Minuten anbiete … sagt
 * dann mindestens 25, Maximum 30“, denn exakte Zeiten gibt es nicht): rund 15 % weniger, auf 5 Minuten gerundet,
 * mindestens 5 Minuten darunter. Unter 10 Minuten bleibt die Dauer fest. Regel vom Koordinator vorgeschlagen.
 */
export function suggestedMin(max: number): number | null {
  if (max < 10) return null;
  return Math.max(5, Math.min(max - 5, Math.round((max * 0.85) / 5) * 5));
}

/** Höchstdauer: bei einer Spanne das Ende, sonst die feste Dauer */
export const maxOf = (plan: ReminderPlan) => plan.durationMax ?? plan.durationMin;

/** Stand des Formulars zu einer neuen Höchstdauer: Die Mindestdauer schlägt die App vor */
export function planWithMax(plan: ReminderPlan, max: number | null): ReminderPlan {
  if (max === null) return { ...plan, durationMin: null, durationMax: null };
  const min = suggestedMin(max);
  return min === null ? { ...plan, durationMin: max, durationMax: null } : { ...plan, durationMin: min, durationMax: max };
}

/**
 * Ende aus Beginn und geschätzter Dauer, z. B. für „In dieser Zeit Apps sperren“ bei „Feste Uhrzeit“ (Koordinator,
 * 2026-12-30): 14:00 und 120 Minuten ergeben 16:00. Über Mitternacht geht es am nächsten Tag weiter (23:30 + 60 → 0:30).
 */
export function endAfter(from: string, minutes: number): string {
  const [h, m] = from.split(':').map(Number);
  const total = (((h * 60 + m + Math.round(minutes)) % 1440) + 1440) % 1440;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
