import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { inOwnOrder, moved } from '../src/data/groupOrder';

const g = (id: string, day: number) => ({ id, createdAt: `2026-11-${String(day).padStart(2, '0')}T10:00:00Z` });
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe('Eigene Reihenfolge der Gruppen', () => {
  const keller = g('keller', 1);
  const cats = g('cats', 2);
  const party = g('party', 3);

  it('ohne Einträge nach Gründungsdatum, die älteste zuerst', () => {
    assert.deepEqual(ids(inOwnOrder([party, keller, cats], new Map())), ['keller', 'cats', 'party']);
  });

  it('einsortierte nach Position', () => {
    const positions = new Map([['party', 0], ['keller', 1], ['cats', 2]]);
    assert.deepEqual(ids(inOwnOrder([keller, cats, party], positions)), ['party', 'keller', 'cats']);
  });

  it('neue Gruppen ohne Position stehen unten', () => {
    const neu = g('neu', 30);
    const alt = g('alt', 1);
    const positions = new Map([['cats', 0], ['party', 1]]);
    assert.deepEqual(ids(inOwnOrder([neu, cats, alt, party], positions)), ['cats', 'party', 'alt', 'neu']);
  });

  it('verschieben nach unten und nach oben', () => {
    assert.deepEqual(moved(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);
    assert.deepEqual(moved(['a', 'b', 'c', 'd'], 3, 0), ['d', 'a', 'b', 'c']);
    assert.deepEqual(moved(['a', 'b', 'c'], 1, 1), ['a', 'b', 'c']);
    assert.deepEqual(moved(['a', 'b', 'c'], 0, 9), ['b', 'c', 'a']);
  });
});
