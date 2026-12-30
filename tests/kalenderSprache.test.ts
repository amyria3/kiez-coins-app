import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { browserSprachen, kalenderSeite } from '../api/_kalender-sprache.mjs';

describe('Kalender-Seite nach Browsersprache', () => {
  it('Deutsch und Englisch direkt', () => {
    assert.equal(kalenderSeite('de-DE,de;q=0.9,en;q=0.8'), '/de/kalender-app');
    assert.equal(kalenderSeite('en-US,en;q=0.9'), '/en/calendar-app');
  });
  it('erste Sprache, die es gibt, gewinnt (wie in der App)', () => {
    assert.equal(kalenderSeite('fr-FR,fr;q=0.9,de;q=0.8,en;q=0.7'), '/de/kalender-app');
    assert.equal(kalenderSeite('uk,ru;q=0.9,en;q=0.5,de;q=0.4'), '/en/calendar-app');
  });
  it('Gewicht q zählt vor der Reihenfolge', () => {
    assert.equal(kalenderSeite('en;q=0.2,de'), '/de/kalender-app');
    assert.deepEqual(browserSprachen('fr;q=0.5, de, en;q=0'), ['de', 'fr']);
  });
  it('ohne passende oder ohne Angabe: Englisch', () => {
    assert.equal(kalenderSeite('fr-FR,ar;q=0.9'), '/en/calendar-app');
    assert.equal(kalenderSeite(null), '/en/calendar-app');
    assert.equal(kalenderSeite('*'), '/en/calendar-app');
  });
});
