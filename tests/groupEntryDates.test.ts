import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { answerOf, concernsMe, doneBy, doneOn, entryKind, mergeBusy, occursOn, peopleInOrder, type GroupEntry } from '../packages/daten/data/groupEntryDates';

const entry = (patch: Partial<GroupEntry>): GroupEntry => ({
  id: 'g',
  groupId: 'f',
  groupName: 'Familie',
  createdAt: '2026-12-27T10:00:00Z',
  want: 'Müll rausbringen',
  people: [],
  done: [],
  ...patch,
});

describe('Gemeinsame Einträge', () => {
  it('einmalig nur an seinem Tag, feste Tage an ihren Wochentagen', () => {
    assert.equal(occursOn(entry({ onDate: '2026-12-28' }), '2026-12-28'), true);
    assert.equal(occursOn(entry({ onDate: '2026-12-28' }), '2026-12-29'), false);
    // 28.12.2026 ist ein Montag
    assert.equal(occursOn(entry({ weekdays: [1, 4] }), '2026-12-28'), true);
    assert.equal(occursOn(entry({ weekdays: [1, 4] }), '2026-12-29'), false);
  });
  it('Termin hat eine Uhrzeit ohne Frist, sonst Aufgabe', () => {
    assert.equal(entryKind({ atTime: '19:30' }), 'termin');
    assert.equal(entryKind({ untilTime: '18:00' }), 'aufgabe');
    assert.equal(entryKind({}), 'aufgabe');
  });
  it('Erledigt: feste Tage je Tag, einmalige für immer, mit Namen', () => {
    const muell = entry({ weekdays: [1], done: [{ day: '2026-12-28', name: 'Tom' }] });
    assert.equal(doneOn(muell, '2026-12-28'), true);
    assert.equal(doneOn(muell, '2027-01-04'), false);
    assert.equal(doneBy(muell, '2026-12-28'), 'Tom');
    assert.equal(doneOn(entry({ onDate: '2026-12-28', done: [{ day: '2026-12-28' }] }), '2026-12-28'), true);
  });
  it('ohne „Wer ist dabei“ betrifft es alle, sonst nur, wer nicht abgesagt hat', () => {
    assert.equal(concernsMe(entry({}), 'du'), true);
    const eltern = entry({ people: [{ userId: 'tom', name: 'Tom', answer: 'yes' }, { userId: 'du', name: 'Du', answer: 'no' }] });
    assert.equal(concernsMe(eltern, 'du'), false);
    assert.equal(concernsMe(eltern, 'tom'), true);
    assert.equal(concernsMe(eltern, 'lea'), false);
    assert.equal(answerOf(eltern, 'du'), 'no');
    assert.equal(answerOf(eltern, 'lea'), undefined);
  });
  it('Reihenfolge: dabei, offen, kann nicht', () => {
    const order = peopleInOrder([
      { userId: 'a', name: 'Rita', answer: 'no' },
      { userId: 'b', name: 'Jonas', answer: 'open' },
      { userId: 'c', name: 'Tom', answer: 'yes' },
    ]).map((p) => p.name);
    assert.deepEqual(order, ['Tom', 'Jonas', 'Rita']);
  });
});

describe('Freie Zeit anderer', () => {
  it('fasst überlappende Termine ohne Titel zu einem Block zusammen', () => {
    const merged = mergeBusy([
      { groupId: 'f', userId: 'tom', name: 'Tom', day: '2026-12-28', starts: '09:00', ends: '11:00' },
      { groupId: 'f', userId: 'tom', name: 'Tom', day: '2026-12-28', starts: '10:30', ends: '14:00' },
      { groupId: 'f', userId: 'tom', name: 'Tom', day: '2026-12-28', starts: '16:00', ends: '17:00' },
    ]);
    assert.deepEqual(merged.map((s) => `${s.starts}-${s.ends}`), ['09:00-14:00', '16:00-17:00']);
  });
  it('mit Titeln bleibt jeder Termin einzeln', () => {
    const merged = mergeBusy([
      { groupId: 'f', userId: 'tom', name: 'Tom', day: '2026-12-28', starts: '09:00', ends: '11:00', title: 'Zahnarzt' },
      { groupId: 'f', userId: 'tom', name: 'Tom', day: '2026-12-28', starts: '10:30', ends: '14:00', title: 'Arbeit' },
    ]);
    assert.equal(merged.length, 2);
  });
});
