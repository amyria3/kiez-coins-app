import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isStrangerHandle, strangerHandle } from '../src/data/strangerHandle';

test('vergebener Deckname: Stranger- mit vier Buchstaben und drei Ziffern', () => {
  for (let i = 0; i < 50; i++) {
    const handle = strangerHandle();
    assert.match(handle, /^Stranger-[a-z]{4}\d{3}$/);
    assert.ok(isStrangerHandle(handle));
    assert.ok(handle.length <= 30);
  }
});

test('eigene Decknamen zählen nicht als vergeben', () => {
  assert.equal(isStrangerHandle('Flotte Lotte'), false);
  assert.equal(isStrangerHandle('Stranger Things'), false);
  assert.equal(isStrangerHandle(''), false);
  assert.equal(isStrangerHandle(undefined), false);
});
