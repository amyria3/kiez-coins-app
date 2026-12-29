import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { habitCount, habitRow, habitsToTick, isHabit, lastDays } from '../packages/daten/data/habits';
import type { Reminder } from '../packages/daten/data/reminders';

// Montag, 2026-12-28, 10:40 (Blatt H)
const NOW = new Date(2026, 11, 28, 10, 40);
const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, createdAt: '2026-12-01T00:00:00Z', ...r });

describe('Habits und Stats (Blatt H, 2026-12-28)', () => {
  const days = lastDays(NOW);
  it('die letzten sieben Tage bis heute', () => {
    assert.deepEqual(days, ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']);
  });
  it('feste Tage: geschafft, verpasst, Pause, frei, heute offen', () => {
    // Mo und Do: 22. Di … 28. Mo
    const yoga = rem({ id: 'y', want: 'Yoga', weekdays: [1, 4] });
    const data = { done: new Map([['y', new Set(['2026-12-24'])]]), skipped: new Map() };
    assert.deepEqual(habitRow(yoga, days, data, NOW), ['free', 'free', 'done', 'free', 'free', 'free', 'open']);
    const klavier = rem({ id: 'k', want: 'Klavier', weekdays: [1, 2, 3, 4, 5, 6, 7], doneToday: true });
    const k = { done: new Map([['k', new Set(['2026-12-22', '2026-12-23'])]]), skipped: new Map([['k', new Set(['2026-12-25'])]]) };
    const row = habitRow(klavier, days, k, NOW);
    assert.deepEqual(row, ['done', 'done', 'missed', 'pause', 'missed', 'missed', 'done']);
    assert.deepEqual(habitCount(klavier, row), { done: 3, of: 6 });
  });
  it('x-mal pro Woche: leere Tage sind frei, Zahl zählt die gezeigten Felder', () => {
    const joggen = rem({ id: 'j', want: 'Joggen', perWeek: 3, doneThisWeek: 0 });
    const row = habitRow(joggen, days, { done: new Map([['j', new Set(['2026-12-23'])]]), skipped: new Map() }, NOW);
    assert.deepEqual(row, ['free', 'done', 'free', 'free', 'free', 'free', 'open']);
    assert.deepEqual(habitCount(joggen, row), { done: 1, of: 3 });
  });
  it('vor dem Anlegen frei', () => {
    const neu = rem({ id: 'n', want: 'Neu', weekdays: [2], createdAt: '2026-12-24T08:00:00Z' });
    assert.equal(habitRow(neu, days, { done: new Map(), skipped: new Map() }, NOW)[0], 'free');
  });
  it('Abhaken: heute die festen Tage, diese Woche die offenen x-mal pro Woche', () => {
    const list = [
      rem({ id: 'y', want: 'Yoga', weekdays: [1, 4], atTime: '08:00', doneToday: true }),
      rem({ id: 'k', want: 'Klavier', weekdays: [1], atTime: '18:00' }),
      rem({ id: 'j', want: 'Joggen', perWeek: 3, doneThisWeek: 1 }),
      rem({ id: 's', want: 'Spazieren', perWeek: 2, doneThisWeek: 2 }),
      rem({ id: 'd', want: 'Di', weekdays: [2] }),
      rem({ id: 'e', want: 'Einmal', onDate: '2026-12-28' }),
      rem({ id: 'p', want: 'Pause', weekdays: [1], atTime: '07:00', skippedToday: true }),
    ];
    assert.equal(isHabit(list[5]), false);
    const { today, week } = habitsToTick(list, NOW);
    // Nach Uhrzeit wie im Entwurf; Geschafftes und Pause bleiben an ihrer Stelle stehen
    assert.deepEqual(today.map((r) => r.id), ['p', 'y', 'k']);
    assert.deepEqual(week.map((r) => r.id), ['j']);
  });
});
