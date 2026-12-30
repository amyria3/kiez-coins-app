import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bildArt, kopfHex } from '../supabase/functions/_shared/bildart';

const bytes = (...teile: (number[] | string)[]) =>
  new Uint8Array(teile.flatMap((t) => (typeof t === 'string' ? [...t].map((c) => c.charCodeAt(0)) : t)));

test('erkennt die Bildarten der App', () => {
  assert.equal(bildArt(bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])), 'jpeg');
  assert.equal(bildArt(bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])), 'png');
  assert.equal(bildArt(bytes('RIFF', [0x24, 0, 0, 0], 'WEBPVP8 ')), 'webp');
  assert.equal(bildArt(bytes('GIF89a', [1, 0, 1, 0])), 'gif');
  // iPhone: Hauptmarke heic
  assert.equal(bildArt(bytes([0, 0, 0, 0x18], 'ftypheic', [0, 0, 0, 0], 'mif1heic')), 'heic');
  // HEIF mit Hauptmarke mif1
  assert.equal(bildArt(bytes([0, 0, 0, 0x1c], 'ftypmif1', [0, 0, 0, 0], 'mif1heic')), 'heic');
  assert.equal(bildArt(bytes([0, 0, 0, 0x1c], 'ftypavif', [0, 0, 0, 0], 'avifmif1')), 'avif');
});

test('lehnt ab, was sich nur als Bild ausgibt', () => {
  assert.equal(bildArt(bytes('<html><script>')), null);
  assert.equal(bildArt(bytes('%PDF-1.7')), null);
  assert.equal(bildArt(bytes('PK', [3, 4, 0, 0])), null);
  // Video (MP4) hat auch einen ftyp-Kasten, ist aber kein Bild
  assert.equal(bildArt(bytes([0, 0, 0, 0x20], 'ftypisom', [0, 0, 2, 0], 'isomiso2mp41')), null);
  assert.equal(bildArt(bytes([0x89], 'PNX', [0x0d, 0x0a, 0x1a, 0x0a])), null);
  assert.equal(bildArt(new Uint8Array()), null);
});

test('Kopf als Hex für die Meldung', () => {
  assert.equal(kopfHex(bytes('%PDF-1.7')), '255044462d312e37');
});
