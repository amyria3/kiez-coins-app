// Anordnung der Stapel in Routine (Daria, 2026-11-30), ohne Speicher und Netz. Getestet in tests/stackView.test.ts.
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import type { Stack } from '@kiezcoins/daten/data/stacks';
import { dueAt } from '@kiezcoins/daten/data/reminderDates';
import { restingOf } from './urgency';

export type ShelfStack = { stack: Stack; cards: Reminder[]; open: number };

/** Zeitpunkt zum Sortieren: Fälligkeit, sonst Beginn des Tages; ohne Datum ganz hinten */
function whenOf(r: Reminder, now: Date): number {
  const due = dueAt(r, now);
  if (due) return due.getTime();
  if (r.onDate) {
    const [y, m, d] = r.onDate.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  return Number.MAX_SAFE_INTEGER;
}

/**
 * Jeder Stapel mit seinen Karten. Reihenfolge im Stapel: offene mit Datum nach Fälligkeit, dann offene ohne Datum in der
 * Reihenfolge, in der sie dazukamen, zuletzt Erledigtes. `open` zählt die offenen Karten. Erinnerungen auf einem Stapel,
 * den es nicht mehr gibt, liegen auf keinem.
 */
export function stackShelf(list: Reminder[], stacks: Stack[], now = new Date()): ShelfStack[] {
  return stacks.map((stack) => {
    const mine = list.filter((r) => r.stackId === stack.id);
    const created = (r: Reminder) => r.createdAt ?? '';
    const cards = [...mine].sort(
      (a, b) =>
        Number(restingOf(a)) - Number(restingOf(b)) || whenOf(a, now) - whenOf(b, now) || created(a).localeCompare(created(b)),
    );
    return { stack, cards, open: cards.filter((r) => !restingOf(r)).length };
  });
}

/** Name des Stapels einer Erinnerung, für die Kopfzeile der Karte in den Tagen */
export function stackNameOf(r: Pick<Reminder, 'stackId'>, stacks: Stack[] | null | undefined): string | undefined {
  return r.stackId ? stacks?.find((s) => s.id === r.stackId)?.name : undefined;
}
