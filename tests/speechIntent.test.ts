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

test('Antwort des Modells auf dem Gerät durchläuft dieselben Regeln', async () => {
  const { checkGuess, inTurn, localInterpreter, shortlist } = await import('../apps/kalender/lib/speechIntent');
  const short = shortlist(list, now);
  const at = (title: string) => short.findIndex((c) => c.title === title);
  const move = checkGuess({ kind: 'move', entry: at('Yoga'), title: '', onDate: '', atTime: '19:00' }, short, now);
  assert.deepEqual(move, { kind: 'move', id: 'yoga', title: 'Yoga', onDate: '2026-12-29', atTime: '19:00', untilTime: '20:00' });
  assert.equal(checkGuess({ kind: 'cancel', entry: at('Zahnarzt'), title: '', onDate: '', atTime: '' }, short, now).kind, 'cancel');
  // Google-Termin, Wiederkehrendes verschieben, unbekannte Nummer, kaputte Uhrzeit, Vergangenheit: nichts ändern
  assert.equal(checkGuess({ kind: 'move', entry: at('Teammeeting'), title: '', onDate: '', atTime: '18:00' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'move', entry: at('Laufen'), title: '', onDate: '', atTime: '18:00' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'done', entry: 99, title: '', onDate: '', atTime: '' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'move', entry: at('Yoga'), title: '', onDate: '', atTime: '25:00' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'move', entry: at('Yoga'), title: '', onDate: '2026-12-01', atTime: '' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'löschen', entry: at('Yoga'), title: '', onDate: '', atTime: '' }, short, now).kind, 'unclear');

  // Reihenfolge: feste Sätze zuerst, das Modell nur bei offenem Satz, Fehler ändern nichts
  let asked = 0;
  const model = async () => (asked++, { kind: 'done' as const, id: 'lauf', title: 'Laufen' });
  const both = inTurn(localInterpreter, model);
  assert.equal((await both('Yoga auf 18 Uhr', list, now)).kind, 'move');
  assert.equal(asked, 0);
  assert.equal((await both('Teammeeting auf 18 Uhr', list, now)).kind, 'unclear');
  assert.equal(asked, 0);
  assert.equal((await both('Ich war heute schon joggen', list, now)).kind, 'done');
  assert.equal(asked, 1);
  const broken = inTurn(localInterpreter, async () => { throw new Error('kaputt'); });
  assert.equal((await broken('Wie wird das Wetter', list, now)).kind, 'unclear');
});

test('zusammengeschriebene Befehle aus der Erkennung (Test 30.12.)', () => {
  const move = interpretLocally('Im Verschieb-Yoga. Auf morgen um 18 Uhr.', list, now);
  assert.equal(move.kind, 'move');
  const create = interpretLocally('Neuer Terminfriseur. Am Freitag um 10 Uhr.', list, now);
  assert.equal(create.kind, 'create');
  assert.equal(create.kind === 'create' && create.title, 'Friseur');
  assert.equal(create.kind === 'create' && create.onDate, '2027-01-01');
  // „Termine“ bleibt ein Wort
  assert.equal(interpretLocally('Neue Termine', list, now).kind, 'unclear');
});
