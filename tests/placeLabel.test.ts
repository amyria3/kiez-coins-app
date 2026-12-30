import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { nameMatches, placeLabel, queryVariants } from '../packages/daten/data/placeLabel';

describe('Ort aus Vorschlag (2026-11-16)', () => {
  it('Park: Name, Ortsteil, Stadt', () =>
    assert.equal(placeLabel({ name: 'Richard-Wagner-Hain', district: 'Zentrum-West', city: 'Leipzig' }), 'Richard-Wagner-Hain, Zentrum-West, Leipzig'));
  it('Laden: Name, Straße, Postleitzahl und Stadt, ohne Ortsteil', () =>
    assert.equal(
      placeLabel({ name: 'Auentee', street: 'Engelsdorfer Straße', housenumber: '156', district: 'Mölkau', city: 'Leipzig', postcode: '04316' }),
      'Auentee, Engelsdorfer Straße 156, 04316 Leipzig',
    ));
  it('Straße ohne Namen, keine Dopplung', () =>
    assert.equal(placeLabel({ name: 'Leipzig', city: 'Leipzig', state: 'Sachsen' }), 'Leipzig'));
});

describe('Zusammengesetzte Ortsnamen (2026-11-16)', () => {
  it('„Wagnerhain“ sucht auch „Wagner hain“', () => assert.deepEqual(queryVariants('Wagnerhain'), ['Wagnerhain', 'Wagner hain']));
  it('mit Leerzeichen oder ohne Ortswort nur die Eingabe', () => {
    assert.deepEqual(queryVariants('Clara Zetkin Park'), ['Clara Zetkin Park']);
    assert.deepEqual(queryVariants('Auentee'), ['Auentee']);
  });
});

describe('Ort aus einer Nachricht nur bei passendem Namen (2026-12-30)', () => {
  it('„Café am Kanal“ ist nicht der Wohnmobilhafen', () => assert.equal(nameMatches('Café am Kanal', 'Wohnmobilhafen am Kanal-Café NOK'), false));
  it('gleicher Name passt, auch ohne Akzent', () => assert.equal(nameMatches('Cafe am Kanal', 'Café am Kanal'), true));
  it('ein Wort mehr im Namen passt', () => assert.equal(nameMatches('Kosmos', 'Kosmoshaus Kosmos'), true));
  it('Praxis mit dem Namen aus der Nachricht passt', () => assert.equal(nameMatches('Physiotherapie Dr. Weber', 'Praxis Dr. Weber'), true));
  it('fremder Name passt nicht', () => assert.equal(nameMatches('Physiotherapie Dr. Weber', 'Weberei Museum Crimmitschau'), false));
  it('ohne Namen nie', () => assert.equal(nameMatches('Kosmos', undefined), false));
});

it('„str.“ sucht auch als „straße“ (Maria Arkadieff, 2026-12-30: „Marktstr. 8“)', () => {
  assert.deepEqual(queryVariants('Marktstr. 8'), ['Marktstr. 8', 'Marktstraße 8']);
  assert.deepEqual(queryVariants('Marktstr 8'), ['Marktstr 8', 'Marktstraße 8']);
  assert.deepEqual(queryVariants('Strand'), ['Strand']);
});
