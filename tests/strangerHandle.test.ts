import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isStrangerHandle, strangerHandle } from '../packages/daten/data/strangerHandle';

test('vergebener Deckname: Stranger- mit vier Buchstaben und drei Ziffern', () => {
  for (let i = 0; i < 50; i++) {
    const handle = strangerHandle();
    assert.match(handle, /^Stranger-[a-z]{4}\d{3}$/);
    assert.ok(handle.length <= 30);
  }
});


test('vergebenen Decknamen erkennen, eigene nicht', () => {
  for (let i = 0; i < 20; i++) assert.ok(isStrangerHandle(strangerHandle()));
  assert.equal(isStrangerHandle('Stille Eule'), false);
  assert.equal(isStrangerHandle('Stranger-Anna'), false);
  assert.equal(isStrangerHandle(undefined), false);
});
