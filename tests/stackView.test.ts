import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import type { Reminder } from '../packages/daten/data/reminders';
import { isOnce, isUndated, onlyOnStack, canSkip, outOfReachOf } from '../packages/daten/data/reminderDates';
import { stackNameOf, stackShelf } from '../packages/daten/data/stackView';
import { restingOf } from '../packages/daten/data/urgency';

const NOW = new Date(2026, 10, 30, 10, 0);
const r = (id: string, patch: Partial<Reminder>): Reminder => ({ id, want: id, doneThisWeek: 0, doneToday: false, ...patch }) as Reminder;
const umzug = { id: 's1', name: 'Umzug', createdAt: '2026-11-30T08:00:00Z' };
const steuer = { id: 's2', name: 'Steuer', createdAt: '2026-11-30T09:00:00Z' };

describe('Einmalig ohne Datum', () => {
  it('ist einmalig, aber weder Wochenziel noch fester Tag', () => {
    assert.equal(isUndated(r('a', {})), true);
    assert.equal(isOnce(r('a', {})), true);
    assert.equal(isUndated(r('b', { perWeek: 3 })), false);
    assert.equal(isUndated(r('c', { weekdays: [1] })), false);
    assert.equal(isUndated(r('d', { onDate: '2026-12-01' })), false);
  });
  it('liegt nur auf dem Stapel, wenn sie einen hat', () => {
    assert.equal(onlyOnStack(r('a', { stackId: 's1' })), true);
    assert.equal(onlyOnStack(r('a', {})), false);
    assert.equal(onlyOnStack(r('a', { stackId: 's1', onDate: '2026-12-01' })), false);
  });
  it('lässt sich nicht aussetzen und ist nie außer Reichweite', () => {
    assert.equal(canSkip(r('a', {}), 1, NOW), false);
    assert.equal(outOfReachOf(r('a', {}), NOW), 0);
  });
  it('ruht, sobald sie heute erledigt ist', () => {
    assert.equal(restingOf(r('a', {})), false);
    assert.equal(restingOf(r('a', { doneToday: true, doneThisWeek: 1 })), true);
  });
});

describe('Stapel in Routine', () => {
  const list = [
    r('frei', {}),
    r('kartons', { stackId: 's1', createdAt: '2026-11-30T08:10:00Z' }),
    r('strom', { stackId: 's1', onDate: '2026-12-03' }),
    r('schluessel', { stackId: 's1', onDate: '2026-12-01', untilTime: '18:00' }),
    r('kueche', { stackId: 's1', createdAt: '2026-11-30T08:05:00Z' }),
    r('erledigt', { stackId: 's1', onDate: '2026-11-30', doneToday: true, doneThisWeek: 1 }),
    r('belege', { stackId: 's2' }),
    r('weg', { stackId: 'gibt-es-nicht' }),
  ];
  it('ordnet: mit Datum nach Fälligkeit, dann ohne Datum nach Anlage, zuletzt Erledigtes', () => {
    const [first] = stackShelf(list, [umzug, steuer], NOW);
    assert.deepEqual(first.cards.map((c) => c.id), ['schluessel', 'strom', 'kueche', 'kartons', 'erledigt']);
    assert.equal(first.open, 4);
  });
  it('jeder Stapel in der Reihenfolge, in der er angelegt wurde, auch leer', () => {
    const shelf = stackShelf(list, [umzug, steuer, { id: 's3', name: 'Leer', createdAt: '2026-11-30T10:00:00Z' }], NOW);
    assert.deepEqual(shelf.map((s) => [s.stack.name, s.cards.length]), [['Umzug', 5], ['Steuer', 1], ['Leer', 0]]);
  });
  it('nennt den Namen des Stapels nur, wenn es ihn gibt', () => {
    assert.equal(stackNameOf(r('a', { stackId: 's2' }), [umzug, steuer]), 'Steuer');
    assert.equal(stackNameOf(r('a', { stackId: 'x' }), [umzug]), undefined);
    assert.equal(stackNameOf(r('a', {}), [umzug]), undefined);
  });
});
