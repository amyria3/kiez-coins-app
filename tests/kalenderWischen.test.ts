import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import type { DayRow } from '../packages/daten/data/dayRows';
import { swipeKinds } from '../apps/kalender/lib/rowSwipe';

/**
 * Wischen im Tag (Maria Arkadieff, 2026-12-29): rechts erledigt, links nicht erledigt, nur an eigenen Einträgen; eigene
 * Termine links bearbeiten (2026-12-30).
 */
const row = (r: Partial<DayRow>): DayRow => ({ key: 'r:r1', source: 'reminder', id: 'r1', title: 'spazieren', sign: 'habit', past: false, ...r });

describe('Wischen im Tag', () => {
  it('offenes Habit und offene Aufgabe: rechts erledigt, links nichts', () => {
    assert.deepEqual(swipeKinds(row({}), true), { right: 'done' });
    assert.deepEqual(swipeKinds(row({ sign: 'aufgabe', overdue: true }), true), { right: 'done' });
  });
  it('erledigt: links nicht erledigt, rechts nichts', () => {
    assert.deepEqual(swipeKinds(row({ sign: 'habitDone', done: true }), true), { left: 'undone' });
  });
  it('Vorschlag und „Morgen zu tun“ lassen sich abhaken', () => {
    const suggestion = { start: 645, length: 30, freeUntil: 732 } as unknown as DayRow['suggestion'];
    assert.deepEqual(swipeKinds(row({ sign: 'aufgabe', suggestion }), true), { right: 'done' });
    assert.deepEqual(swipeKinds(row({ waiting: true }), true), { right: 'done' });
  });
  it('an anderen Tagen kein Abhaken, wie das Kästchen', () => {
    assert.deepEqual(swipeKinds(row({}), false), {});
  });
  it('eigener Termin: links bearbeiten, auch an anderen Tagen', () => {
    assert.deepEqual(swipeKinds(row({ sign: 'termin' }), false), { left: 'edit' });
  });
  it('nichts, was andere betrifft oder nur gelesen wird', () => {
    assert.deepEqual(swipeKinds(row({ source: 'group' }), true), {});
    assert.deepEqual(swipeKinds(row({ source: 'group', group: { name: 'Familie', myAnswer: 'open', with: [] } }), true), {});
    assert.deepEqual(swipeKinds(row({ source: 'event', sign: 'linked' }), true), {});
    assert.deepEqual(swipeKinds(row({ source: 'saved', sign: 'saved' }), true), {});
    assert.deepEqual(swipeKinds(row({ sign: 'termin', cancelled: true }), true), {});
  });
});
