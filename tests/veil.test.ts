import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { veil } from '../src/data/digitalCard.mjs';

// Verdeckte Angaben der Visitenkarte (Daria, 07.12.2026): Der Platzhalter verrät nichts außer der Form
describe('veil', () => {
  it('ersetzt jeden Buchstaben und jede Ziffer, Zeichen dazwischen bleiben', () => {
    const v = veil('maria.k@example.de');
    assert.equal(v.length, 'maria.k@example.de'.length);
    assert.equal(v.replace(/[^.@]/g, ''), '.@.');
    assert.ok(!/maria|example/.test(v));
  });
  it('Telefon bleibt eine Folge aus Ziffern mit Leerzeichen und Plus', () => {
    const v = veil('+49 170 1234567');
    assert.match(v, /^\+\d\d \d{3} \d{7}$/);
    assert.notEqual(v, '+49 170 1234567');
  });
  it('Zeilen der Adresse bleiben, Großbuchstaben auch', () => {
    const v = veil('Lindenstraße 4\n04109 Leipzig');
    assert.equal(v.split('\n').length, 2);
    assert.match(v, /^[A-Z]/);
    assert.ok(!v.includes('Linden') && !v.includes('Leipzig'));
  });
  it('leer bleibt leer', () => assert.equal(veil(''), ''));
});
