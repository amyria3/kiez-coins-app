import { test } from 'node:test';
import assert from 'node:assert/strict';

import { forSearchEngines, hasUnripe } from '../src/data/searchIndex.mjs';

const s = { name: 'Auentee', address: 'Auenstraße 1', phone: '030 123', email: null, lat: 52.5, lng: 13.4, links: ['https://a.test', 'https://b.test'] };

test('Suchmaschinen sehen nur, was 30 Tage öffentlich steht', () => {
  const out = forSearchEngines(s, new Set(['phone', 'link:https://a.test']));
  assert.equal(out.address, null);
  assert.equal(out.lat, null);
  assert.equal(out.phone, '030 123');
  assert.deepEqual(out.links, ['https://a.test']);
  assert.equal(out.name, 'Auentee');
  assert.equal(s.address, 'Auenstraße 1');
});

test('Ohne Antwort der Datenbank fehlt alles', () => {
  const out = forSearchEngines(s, new Set());
  assert.equal(out.address, null);
  assert.equal(out.phone, null);
  assert.deepEqual(out.links, []);
});

test('Unreifes erkennt jede Angabe einzeln', () => {
  assert.equal(hasUnripe(s, new Set(['address', 'phone', 'link:https://a.test', 'link:https://b.test'])), false);
  assert.equal(hasUnripe(s, new Set(['address', 'phone', 'link:https://a.test'])), true);
  assert.equal(hasUnripe({ ...s, links: [] }, new Set(['address'])), true);
});
