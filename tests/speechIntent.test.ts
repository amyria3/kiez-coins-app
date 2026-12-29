import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dayIn, interpretLocally, timeIn, type Candidate } from '../apps/kalender/lib/speechIntent';

// Dienstag, 29.12.2026, 10 Uhr
const now = new Date(2026, 11, 29, 10, 0);
const list: Candidate[] = [
  { id: 'yoga', title: 'Yoga', onDate: '2026-12-29', atTime: '17:00', untilTime: '18:00' },
  { id: 'zahn', title: 'Zahnarzt', onDate: '2026-12-30', atTime: '09:00', untilTime: '09:30' },
  { id: 'lauf', title: 'Laufen', repeating: true },
  { id: 'g1', title: 'Teammeeting', readOnly: true },
];

test('Uhrzeiten', () => {
  assert.equal(timeIn('auf 18 uhr'), 18 * 60);
  assert.equal(timeIn('um 18:30'), 18 * 60 + 30);
  assert.equal(timeIn('um halb 7'), 18 * 60 + 30);
  assert.equal(timeIn('um 7 uhr morgens'), 7 * 60);
  assert.equal(timeIn('viertel nach 9'), 9 * 60 + 15);
  assert.equal(timeIn('yoga verschieben'), null);
});

test('Tage', () => {
  assert.equal(dayIn('morgen', now), '2026-12-30');
  assert.equal(dayIn('übermorgen', now), '2026-12-31');
  assert.equal(dayIn('am freitag', now), '2027-01-01');
});

test('verschieben behält die Dauer', () => {
  const i = interpretLocally('Yoga auf 18 Uhr', list, now);
  assert.deepEqual(i, { kind: 'move', id: 'yoga', title: 'Yoga', onDate: '2026-12-29', atTime: '18:00', untilTime: '19:00' });
  const z = interpretLocally('Verschieb den Zahnarzt auf Freitag um 10', list, now);
  assert.equal(z.kind, 'move');
  if (z.kind === 'move') assert.deepEqual([z.onDate, z.atTime, z.untilTime], ['2027-01-01', '10:00', '10:30']);
});

test('anlegen', () => {
  const i = interpretLocally('Neuer Termin Friseur morgen um 15 Uhr', list, now);
  assert.equal(i.kind, 'create');
  if (i.kind === 'create') assert.deepEqual([i.title, i.onDate, i.atTime], ['Friseur', '2026-12-30', '15:00']);
});

test('absagen und abhaken', () => {
  assert.equal(interpretLocally('Sag den Zahnarzt ab', list, now).kind, 'cancel');
  assert.equal(interpretLocally('Laufen erledigt', list, now).kind, 'done');
});

test('Unklares ändert nichts', () => {
  assert.equal(interpretLocally('Wie wird das Wetter', list, now).kind, 'unclear');
  assert.equal(interpretLocally('Kino auf 18 Uhr', list, now).kind, 'unclear');
  assert.equal(interpretLocally('Teammeeting auf 18 Uhr', list, now).kind, 'unclear');
  assert.equal(interpretLocally('Laufen auf 18 Uhr', list, now).kind, 'unclear');
});

test('„übermorgen“ gehört nicht in den Titel', () => {
  const i = interpretLocally('Neuer Termin Friseur übermorgen um 15 Uhr', list, now);
  assert.equal(i.kind, 'create');
  if (i.kind === 'create') assert.deepEqual([i.title, i.onDate], ['Friseur', '2026-12-31']);
});
