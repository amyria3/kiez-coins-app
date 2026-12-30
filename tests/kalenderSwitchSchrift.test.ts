import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { labelScaleToFit } from '../apps/kalender/lib/switchScale';

/** Offene Switch bei großer Systemschrift: in eine Zeile statt „S… H… S…“ (Simulator am Mac, 2026-12-30) */
describe('labelScaleToFit', () => {
  it('lässt die Schrift wachsen, solange die Reihe passt', () => {
    assert.equal(labelScaleToFit(350, 200, 80, 1.6), 1.6);
  });
  it('begrenzt die Schrift, damit die Reihe in eine Zeile passt', () => {
    // 350 − 200 − 1 = 149 für 100 pt Beschriftung: höchstens 1,45-fach
    assert.equal(labelScaleToFit(350, 200, 100, 1.6), 1.45);
  });
  it('geht nie unter die normale Größe', () => {
    assert.equal(labelScaleToFit(300, 200, 170, 1.6), 1);
  });
  it('ändert bei normaler Schrift nichts', () => {
    assert.equal(labelScaleToFit(300, 200, 170, 1), 1);
    assert.equal(labelScaleToFit(0, 200, 170, 1.3), 1.3);
  });
});
