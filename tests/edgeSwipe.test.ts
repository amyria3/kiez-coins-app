import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { EDGE_BACK, EDGE_FROM, edgeBacks, edgeStarts } from '../packages/ui/lib/edgeSwipeRule';

describe('Zurückwischen vom Rand (Zelle fürs Bearbeiten am iPhone)', () => {
  it('beginnt nur am linken Rand und waagerecht', () => {
    assert.equal(edgeStarts(EDGE_FROM, 20, 2), true);
    assert.equal(edgeStarts(EDGE_FROM + 1, 20, 2), false);
    assert.equal(edgeStarts(4, 20, 30), false);
  });
  it('geht zurück, wenn weit oder schnell genug', () => {
    assert.equal(edgeBacks(EDGE_BACK, 0), true);
    assert.equal(edgeBacks(40, 0.8), true);
    assert.equal(edgeBacks(40, 0.1), false);
  });
  it('die Zelle am Handy hängt daran', () => {
    const day = readFileSync('apps/kalender/app/index.tsx', 'utf8');
    assert.match(day, /useEdgeSwipeBack\(opened/);
    assert.match(day, /<View style=\{styles\.edgeStrip\} \{\.\.\.edgeBack\} \/>/);
  });
});
