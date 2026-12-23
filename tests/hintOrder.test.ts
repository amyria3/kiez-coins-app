import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hintInTurn } from '../src/data/hintOrder';

test('immer nur ein Hinweis, der erste der Reihenfolge', () => {
  assert.equal(hintInTurn(new Set()), null);
  assert.equal(hintInTurn(new Set(['install', 'news'])), 'news');
  assert.equal(hintInTurn(new Set(['install', 'push', 'update'])), 'update');
  assert.equal(hintInTurn(new Set(['install'])), 'install');
});
