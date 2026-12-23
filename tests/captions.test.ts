import { test } from 'node:test';
import assert from 'node:assert/strict';

import { captionsFor, setCaption, withoutCaption } from '../src/data/captions';

test('Bildunterschriften: setzen, Foto entfernen, speichern', () => {
  assert.deepEqual(setCaption(undefined, 2, 'drei'), ['', '', 'drei']);
  assert.deepEqual(withoutCaption(['eins', 'zwei', 'drei'], 1), ['eins', 'drei']);
  assert.deepEqual(captionsFor([' eins ', '', 'drei', 'vier'], 3), ['eins', '', 'drei']);
  // Ein Foto oder keine Unterschrift: nichts speichern
  assert.deepEqual(captionsFor(['eins'], 1), []);
  assert.deepEqual(captionsFor(['', ' '], 2), []);
  // Unterschrift zu einem entfernten Foto fällt weg
  assert.deepEqual(captionsFor(['eins', 'zwei', 'drei'], 2), ['eins', 'zwei']);
});
