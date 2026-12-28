import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { easyPlan, mergeCheckIn, ratingOf, sickPlan } from '../src/data/checkIn';
import type { Reminder } from '../packages/daten/data/reminders';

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
  it('nennt die Vorhaben von heute ohne Termine und verschiebt nichts', () => {
    assert.deepEqual(easyPlan([joga, klavier, zahnarzt, altglas], NOW).map((x) => x.want), ['Joga', 'Klavier']);
  });
});

describe('mergeCheckIn', () => {
  const today = '2026-11-30';
  it('nimmt das Befinden vom Server, wenn das Gerät nichts weiß (anderes Gerät)', () => {
    const { day, push } = mergeCheckIn(null, { mood: 'gut', answers: ['a'] }, today);
    assert.deepEqual(day, { day: today, mood: 'gut', answers: ['a'] });
    assert.equal(push, false);
  });
  it('speichert nach, was auf dem Gerät steht und auf dem Server fehlt', () => {
    const local = { day: today, mood: 'krank' as const, answers: ['zahnarzt'] };
    assert.equal(mergeCheckIn(local, null, today).push, true);
    assert.equal(mergeCheckIn(local, { mood: 'krank', answers: [] }, today).push, true);
    assert.equal(mergeCheckIn(local, { mood: 'krank', answers: ['zahnarzt'] }, today).push, false);
  });
  it('hält sich ohne Server an das Gerät und speichert dann nichts', () => {
    const { day, push } = mergeCheckIn({ day: today, mood: 'gut', answers: [] }, undefined, today);
    assert.equal(day.mood, 'gut');
    assert.equal(push, false);
  });
  it('vergisst Antworten von gestern', () => {
    const { day } = mergeCheckIn({ day: '2026-11-29', mood: 'gut', answers: ['x'] }, null, today);
    assert.deepEqual(day, { day: today, mood: null, answers: [] });
  });
  it('fragt wieder, wenn niemand geantwortet hat', () => {
    assert.equal(mergeCheckIn(null, null, today).day.mood, null);
  });
});
