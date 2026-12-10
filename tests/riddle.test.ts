import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { normalizeGuess, riddleDraftOf, riddleInput, riddleProblem, variantCoveredBy } from '../src/data/riddle';

const d = (patch: Partial<Parameters<typeof riddleInput>[0]>) => ({ on: true, question: 'Was ist rund?', answer: '', variants: [], ...patch });

describe('Rätsel: Lösung vergleichen wie der Server', () => {
  // Dieselben Fälle wie beim Test von riddle_normalize in Postgres (10.12.2026)
  it('Groß und klein, Umlaute, Satzzeichen und Leerzeichen zählen nicht', () => {
    assert.equal(normalizeGuess('  Der   Bär!'), 'der baer');
    assert.equal(normalizeGuess('baer?'), 'baer');
    assert.equal(normalizeGuess('Grüße, Straße'), 'gruesse strasse');
    assert.equal(normalizeGuess('Bär, Łódź! Йод œuvre Ťůý ÿ'), 'baer lodz йод ouvre tuy y');
    assert.equal(normalizeGuess('Ça va? Привіт, „Світе“!  Ärger – ẞ'), 'ca va привіт світе aerger ss');
  });
  it('„Bar“ ist nicht „Bär“', () => {
    assert.notEqual(normalizeGuess('Bar'), normalizeGuess('Bär'));
  });
});

describe('Rätsel: Formular', () => {
  it('ohne Schalter kein Rätsel und nichts fehlt', () => {
    assert.equal(riddleInput({ ...d({}), on: false }), undefined);
    assert.equal(riddleProblem({ ...d({}), on: false }), undefined);
  });
  it('Frage und Lösung sind Pflicht, Satzzeichen allein sind keine Lösung', () => {
    assert.equal(riddleProblem(d({ question: ' ' })), 'question');
    assert.equal(riddleProblem(d({ answer: '?!' })), 'answer');
    assert.equal(riddleProblem(d({ answer: 'Mond' })), undefined);
  });
  it('Lösung zuerst, doppelte und leere Varianten fallen weg', () => {
    assert.deepEqual(riddleInput(d({ answer: ' Der Mond ', variants: ['der mond!', '', 'Mond', 'MOND'] })), {
      question: 'Was ist rund?',
      answers: ['Der Mond', 'Mond'],
    });
  });
  it('sagt, wann eine Variante schon als richtig zählt', () => {
    const form = d({ answer: 'Bär', variants: ['baer', 'Teddy', 'teddy.'] });
    assert.deepEqual([0, 1, 2].map((i) => variantCoveredBy(form, i)), [true, false, true]);
  });
  it('Entwurf zurück ins Formular', () => {
    assert.deepEqual(riddleDraftOf({ question: 'Q', answers: ['A', 'B'] }), { on: true, question: 'Q', answer: 'A', variants: ['B'] });
    assert.equal(riddleDraftOf(undefined).on, false);
  });
});
