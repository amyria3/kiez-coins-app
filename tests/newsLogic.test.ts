import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { newsFresh, olderThan } from '../src/data/newsLogic';

describe('Neue Funktionen', () => {
  it('vergleicht App-Versionen', () => {
    assert.equal(olderThan('1.0.1', '1.0.2'), true);
    assert.equal(olderThan('1.0.2', '1.0.2'), false);
    assert.equal(olderThan('1.1', '1.0.9'), false);
    assert.equal(olderThan('1.0', '1.0.1'), true);
    assert.equal(olderThan('2.0.0', '10.0.0'), true);
    assert.equal(olderThan(null, '1.0.2'), false);
    assert.equal(olderThan('1.0.1', null), false);
    assert.equal(olderThan('abc', '1.0.2'), false);
  });
  it('zeigt Neuigkeiten zwei Wochen lang', () => {
    const now = Date.parse('2026-12-23T12:00:00Z');
    assert.equal(newsFresh('2026-12-20T12:00:00Z', now), true);
    assert.equal(newsFresh('2026-12-01T12:00:00Z', now), false);
    assert.equal(newsFresh('kaputt', now), false);
  });
});
