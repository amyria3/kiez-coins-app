import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { labelCap, restLayouts, spaceOf, tracksOf } from '../src/lib/segmentTracks';

const M = { pad: 8, tightPad: 4, extra: 8, barPad: 4 };

describe('Umschalter: Spuren nach Bereich', () => {
  it('Privat bekommt vor den geteilten Modi eine eigene Spur', () => {
    assert.deepEqual(tracksOf([{ key: 'private' }, { key: 'groups' }, { key: 'nearby' }, { key: 'everywhere' }]), [[0], [1, 2, 3]]);
  });
  it('Einträge eines Bereichs teilen eine Spur, auch in „Me & Myself“', () => {
    assert.deepEqual(tracksOf([{ key: 'structure', space: 'me' }, { key: 'private', space: 'me' }]), [[0, 1]]);
    assert.deepEqual(tracksOf([{ key: 'active' }, { key: 'archive' }]), [[0, 1]]);
  });
  it('ein Eintrag vorn im Bereich „me“ trennt wie Privat', () => {
    assert.deepEqual(tracksOf([{ key: 'lead', space: 'me' }, { key: 'groups' }, { key: 'nearby' }]), [[0], [1, 2]]);
  });
  it('Privat gehört ohne Angabe zu Me & Myself', () => {
    assert.equal(spaceOf({ key: 'private' }), 'me');
    assert.equal(spaceOf({ key: 'kiez' }), 'shared');
  });
});

describe('Umschalter: Lage des Knopfs', () => {
  it('ein Eintrag allein füllt seine Spur bis auf den Rand', () => {
    assert.deepEqual(restLayouts([80], 80 + 2 * 16 + 2 * 4, 8, M), [{ x: 4, width: 112 }]);
  });
  it('der gewählte Reiter bekommt den Zuschlag, der Rest verteilt sich gleich', () => {
    const [a, b] = restLayouts([50, 50], 200, 8, M);
    // Innen 192: gewählt 50 + 2 × 8 + 2 × 8 = 82, daneben 66, freie 44 zu gleichen Teilen
    assert.deepEqual(a, { x: 4, width: 104 });
    // Ist der zweite gewählt, liegt er hinter dem schmaleren ersten: 4 + 66 + 22
    assert.deepEqual(b, { x: 92, width: 104 });
  });
});

describe('Umschalter: Kürzen', () => {
  it('ohne Wahl auf der Spur bleibt mehr Platz für die Beschriftungen', () => {
    // Innen 192, drei Reiter je 44 mit Polsterung 2 × 8: ohne Wahl passt alles, mit Wahl nicht
    assert.equal(labelCap([44, 44, 44], null, 200, 8, M), Infinity);
    assert.ok(labelCap([44, 44, 44], 0, 200, 8, M) < 44);
  });
});
