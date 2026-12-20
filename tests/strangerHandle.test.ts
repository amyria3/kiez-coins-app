import assert from 'node:assert/strict';
import { test } from 'node:test';

import { strangerHandle } from '../src/data/strangerHandle';

test('vergebener Deckname: Stranger- mit vier Buchstaben und drei Ziffern', () => {
  for (let i = 0; i < 50; i++) {
    const handle = strangerHandle();
    assert.match(handle, /^Stranger-[a-z]{4}\d{3}$/);
    assert.ok(handle.length <= 30);
  }
});

