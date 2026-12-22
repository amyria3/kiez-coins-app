import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doubleEnterText } from '../src/lib/doubleEnterText';

test('zweites Enter direkt nach dem ersten schickt den Text davor ab', () => {
  assert.equal(doubleEnterText('Hallo\n', 'Hallo\n\n')?.trim(), 'Hallo');
  assert.equal(doubleEnterText('Zeile 1\nZeile 2\n', 'Zeile 1\nZeile 2\n\n')?.trim(), 'Zeile 1\nZeile 2');
});

test('mitten im Text', () => {
  assert.equal(doubleEnterText('Hallo\nWelt', 'Hallo\n\nWelt'), 'Hallo\nWelt');
});

test('ein einzelnes Enter oder anderes Tippen schickt nicht ab', () => {
  assert.equal(doubleEnterText('Hallo', 'Hallo\n'), null);
  assert.equal(doubleEnterText('Hallo\n', 'Hallo\na'), null);
  assert.equal(doubleEnterText('Hallo\n', 'Hallo\n\n\n'), null);
  assert.equal(doubleEnterText('', '\n'), null);
});
