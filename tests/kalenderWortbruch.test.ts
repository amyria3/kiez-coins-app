import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { breaksWord } from '../apps/kalender/lib/wordBreak';

/** Karten im Raster: am iPhone mitten im Wort umgebrochen? (Simulator am Mac, 2026-12-30) */
describe('breaksWord', () => {
  it('erkennt den Schnitt durch ein Wort', () => {
    assert.equal(breaksWord(['Jogg', 'en']), true);
    assert.equal(breaksWord(['Chor', 'prob', 'e']), true);
    assert.equal(breaksWord(['Zahn', 'arzt']), true);
  });
  it('lässt Umbrüche an Leerzeichen, Strich und Zeilenende stehen', () => {
    assert.equal(breaksWord(['Klavier ', 'üben']), false);
    assert.equal(breaksWord(['Jog-', 'gen']), false);
    assert.equal(breaksWord(['09:30\n', 'Yoga']), false);
    assert.equal(breaksWord(['Yoga']), false);
    assert.equal(breaksWord([]), false);
  });
});
