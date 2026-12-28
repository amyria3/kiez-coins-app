import { test } from 'node:test';
import assert from 'node:assert/strict';

import { gapsFor, widthClassOf } from '@kiezcoins/ui/theme/gap';

test('Breitenklassen folgen den Schwellen der Desktop-Fassung', () => {
  assert.equal(widthClassOf(1400, false), 0);
  assert.equal(widthClassOf(679, true), 0);
  assert.equal(widthClassOf(680, true), 1);
  assert.equal(widthClassOf(1199, true), 1);
  assert.equal(widthClassOf(1200, true), 2);
});

test('Die Rollen folgen aufeinander', () => {
  for (const c of [0, 1, 2] as const) {
    const g = gapsFor(c);
    assert.ok(g.tight < g.inner && g.inner < g.item, 'tight < inner < item');
    assert.ok(g.inset > g.item, 'inset > item');
    assert.ok(g.block >= 2 * g.item, 'block mindestens doppelt so groß wie item');
  }
});

test('Abstände an der Schrift bleiben fest, Flächen wachsen', () => {
  const [a, b, c] = [gapsFor(0), gapsFor(1), gapsFor(2)];
  assert.equal(a.inner, c.inner);
  assert.ok(a.gutter < b.gutter && b.gutter < c.gutter);
});
