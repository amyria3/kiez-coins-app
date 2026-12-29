import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { breakCounts, breakDaysInWeek, breakOn, endedBreak, type HabitBreak } from '../packages/daten/data/breaks';
import { goalOf } from '../packages/daten/data/reminderDates';
import { habitRow } from '../packages/daten/data/habits';
import type { Reminder } from '../packages/daten/data/reminders';

const b = (reason: HabitBreak['reason'], from: string, until: string, id = reason): HabitBreak => ({ id, reason, from, until });
// Montag, 21.12.2026
const MONDAY = new Date(2026, 11, 21);

describe('Krank, Reise, Besuch (Maria, 2026-12-29)', () => {
  it('gilt an jedem Tag von bis, die zuletzt begonnene gewinnt', () => {
    const list = [b('travel', '2026-12-20', '2026-12-27'), b('sick', '2026-12-23', '2026-12-23')];
    assert.equal(breakOn(list, '2026-12-22'), 'travel');
    assert.equal(breakOn(list, '2026-12-23'), 'sick');
    assert.equal(breakOn(list, '2026-12-28'), undefined);
  });
  it('Tage der Woche, bei festen Tagen nur die eigenen', () => {
    const list = [b('plans', '2026-12-23', '2026-12-25')];
    assert.equal(breakDaysInWeek(list, MONDAY), 3);
    assert.equal(breakDaysInWeek(list, MONDAY, [1, 3, 5]), 2);
  });
  it('senkt das Wochenziel: feste Tage je Tag, x-mal pro Woche erst, wenn die freien Tage nicht reichen', () => {
    assert.equal(goalOf({ weekdays: [1, 3, 5], breakDaysThisWeek: 2 }), 1);
    assert.equal(goalOf({ perWeek: 3, breakDaysThisWeek: 2 }), 3);
    assert.equal(goalOf({ perWeek: 3, breakDaysThisWeek: 5 }), 2);
    assert.equal(goalOf({ perWeek: 3, breakDaysThisWeek: 7 }), 0);
  });
  it('Stats zählen je Grund getrennt, nur bis heute', () => {
    const list = [b('sick', '2026-12-01', '2026-12-02'), b('travel', '2026-12-10', '2026-12-31')];
    const days = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
    assert.deepEqual(breakCounts(list, days, '2026-12-12'), { sick: 2, travel: 3, plans: 0 });
  });
  it('beenden: begonnene enden gestern, heutige fallen weg', () => {
    assert.equal(endedBreak(b('travel', '2026-12-20', '2026-12-31'), '2026-12-29')?.until, '2026-12-28');
    assert.equal(endedBreak(b('sick', '2026-12-29', '2026-12-29'), '2026-12-29'), null);
  });
  it('in der Reihe grau statt rot, nur an den eigenen Tagen', () => {
    const r = { id: 'y', want: 'Yoga', weekdays: [1, 3], doneThisWeek: 0, doneToday: false, createdAt: '2026-12-01T08:00:00Z' } as Reminder;
    const data = { done: new Map(), skipped: new Map(), breaks: [b('travel', '2026-12-21', '2026-12-22')] };
    const row = habitRow(r, ['2026-12-21', '2026-12-22', '2026-12-23'], data, new Date(2026, 11, 24, 10));
    assert.deepEqual(row, ['pause', 'free', 'missed']);
  });
});
