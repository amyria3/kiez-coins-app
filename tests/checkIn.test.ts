import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { easyPlan, ratingOf, sickPlan } from '../src/data/checkIn';
import type { Reminder } from '../src/data/reminders';

// Montag, 2026-11-30, 9:40 Ortszeit
const NOW = new Date(2026, 10, 30, 9, 40);
const r = (o: Partial<Reminder>): Reminder => ({ id: o.want ?? 'x', want: 'x', doneThisWeek: 0, ...o }) as Reminder;
const joga = r({ want: 'Joga', weekdays: [1, 2, 3, 4, 5, 6, 7] });
const klavier = r({ want: 'Klavier', perWeek: 4 });
const zahnarzt = r({ want: 'Zahnarzt', onDate: '2026-11-30', atTime: '13:00' });
const altglas = r({ want: 'Altglas', weekdays: [6] });
const steuer = r({ want: 'Steuer', onDate: '2026-11-30', untilTime: '18:00' });

describe('ratingOf', () => {
  it('stuft nach Anteil ganz und halb geschaffter Tage', () => {
    assert.equal(ratingOf(9, 0, 1), 'stark');
    assert.equal(ratingOf(14, 4, 11), 'nichtSchlecht');
    assert.equal(ratingOf(7, 0, 3), 'wow');
    assert.equal(ratingOf(1, 0, 9), 'naja');
    assert.equal(ratingOf(0, 0, 0), 'naja');
  });
});

describe('sickPlan', () => {
  it('setzt heutige Aufgaben aus und behält Termine', () => {
    const plan = sickPlan([joga, klavier, zahnarzt, altglas, steuer], NOW);
    assert.deepEqual(plan.skip.map((x) => x.want), ['Joga', 'Klavier']);
    assert.deepEqual(plan.postpone.map((x) => x.want), ['Steuer']);
    assert.deepEqual(plan.termine.map((x) => x.want), ['Zahnarzt']);
  });
});

describe('easyPlan', () => {
  it('behält Termine, schiebt und setzt den Rest aus', () => {
    const plan = easyPlan([joga, klavier, zahnarzt], NOW);
    assert.deepEqual(plan.keep.map((x) => x.want), ['Zahnarzt']);
    assert.deepEqual(plan.postpone.map((x) => x.want), ['Klavier']);
    assert.deepEqual(plan.skip.map((x) => x.want), ['Joga']);
  });
  it('ohne Termin bleibt die erste Aufgabe', () => {
    const plan = easyPlan([joga, klavier], NOW);
    assert.deepEqual(plan.keep.map((x) => x.want), ['Joga']);
  });
});
