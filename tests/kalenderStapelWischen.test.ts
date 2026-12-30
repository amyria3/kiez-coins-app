import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import type { Reminder } from '../packages/daten/data/reminders';
import { reminderMenu } from '../apps/kalender/lib/rowMenu';
import { movedTooFar, pointOf } from '../packages/ui/lib/tapGuard';

/**
 * Stapel und Antippen (Maria Arkadieff, 2026-12-30): im Stapel löscht Wischen nach links, das Menü hat dort deshalb
 * immer „Löschen“ (Weg bei ausgeschaltetem Wischen). Eine Bewegung über einen Eintrag öffnet ihn nie.
 */
const now = new Date(2026, 11, 30, 10, 0);
const rem = (r: Partial<Reminder>): Reminder => ({ id: 'r1', want: 'milch kaufen', doneThisWeek: 0, doneToday: false, ...r });

describe('Menü im Stapel', () => {
  it('offene Aufgabe: im Tag kein Löschen, im Stapel Löschen vor „Endgültig löschen“', () => {
    const r = rem({ onDate: '2026-12-30', stackId: 's1' });
    assert.ok(!reminderMenu(r, now).includes('delete'));
    const ids = reminderMenu(r, now, { onStack: true });
    assert.equal(ids.indexOf('delete'), ids.indexOf('erase') - 1);
  });
  it('erledigt: Löschen steht nur einmal darin', () => {
    const ids = reminderMenu(rem({ onDate: '2026-12-30', stackId: 's1', doneToday: true }), now, { onStack: true });
    assert.equal(ids.filter((i) => i === 'delete').length, 1);
  });
  it('Termin auf dem Stapel: Löschen neben Absagen', () => {
    const ids = reminderMenu(rem({ onDate: '2026-12-30', atTime: '09:30', stackId: 's1' }), now, { onStack: true });
    assert.ok(ids.includes('cancel') && ids.includes('delete'));
  });
});

describe('Bewegen ist kein Tippen', () => {
  it('ein paar Punkte zählen noch als Tippen, ein Wisch nicht', () => {
    assert.equal(movedTooFar({ x: 100, y: 100 }, { x: 106, y: 103 }), false);
    assert.equal(movedTooFar({ x: 100, y: 100 }, { x: 140, y: 102 }), true);
    assert.equal(movedTooFar({ x: 100, y: 100 }, { x: 60, y: 100 }), true);
  });
  it('ohne Lage bleibt es ein Tippen (Tastatur, Vorleseprogramm)', () => {
    assert.equal(movedTooFar(null, { x: 1, y: 1 }), false);
    assert.equal(movedTooFar(pointOf(undefined), pointOf({ nativeEvent: {} })), false);
  });
  it('Browser mit Touch: Lage aus changedTouches', () => {
    assert.deepEqual(pointOf({ nativeEvent: { changedTouches: [{ pageX: 3, pageY: 4 }] } }), { x: 3, y: 4 });
  });
});
