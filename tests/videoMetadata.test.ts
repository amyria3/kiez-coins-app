import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isoVideo, stripVideoMetadata } from '../src/lib/videoMetadata';

/** Kasten aus Typ und Inhalt */
const box = (type: string, ...parts: Uint8Array[]): Uint8Array => {
  const size = 8 + parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, size);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  let at = 8;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const text = (s: string) => new TextEncoder().encode(s);
/** mvhd Version 0: Version und Flags, Erstell- und Änderungszeit, Rest des Kastens */
const mvhd = () => {
  const body = new Uint8Array(100);
  new DataView(body.buffer).setUint32(4, 3_850_000_000);
  new DataView(body.buffer).setUint32(8, 3_850_000_001);
  return box('mvhd', body);
};
const contains = (bytes: Uint8Array, needle: string) => new TextDecoder('latin1').decode(bytes).includes(needle);

const sample = () => {
  const file = [
    box('ftyp', text('qt  '), new Uint8Array(4)),
    box('moov', mvhd(), box('trak', box('tkhd', new Uint8Array(84)), box('udta', text('©xyz+51.3397+012.3731/'))), box('udta', text('©mak Apple')), box('meta', text('com.apple.quicktime.location.ISO6709 +51.3+012.3'))),
    box('mdat', text('BILDDATEN')),
  ];
  const all = new Uint8Array(file.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of file) {
    all.set(b, at);
    at += b.length;
  }
  return all;
};

test('entfernt Ort, Gerät und Zeiten, Größe und Bilddaten bleiben', () => {
  const bytes = sample();
  const before = bytes.length;
  assert.ok(contains(bytes, '+51.3397'));
  const cleared = stripVideoMetadata(bytes.buffer);
  assert.equal(bytes.length, before);
  assert.ok(cleared >= 4);
  assert.ok(!contains(bytes, '+51.3'));
  assert.ok(!contains(bytes, 'Apple'));
  assert.ok(!contains(bytes, 'udta'));
  assert.ok(contains(bytes, 'BILDDATEN'));
  // Erstellzeit in mvhd genullt
  const at = new TextDecoder('latin1').decode(bytes).indexOf('mvhd');
  const view = new DataView(bytes.buffer);
  assert.ok(at > 0);
  assert.equal(view.getUint32(at + 4 + 4), 0);
  assert.equal(view.getUint32(at + 4 + 8), 0);
});

test('WebM und Unbekanntes bleiben unverändert', () => {
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const copy = webm.slice();
  assert.equal(isoVideo(webm.buffer), false);
  assert.equal(stripVideoMetadata(webm.buffer), 0);
  assert.deepEqual(webm, copy);
});

test('kaputte Größen brechen nicht', () => {
  const bytes = box('ftyp', text('isom'));
  const bad = new Uint8Array(bytes.length + 8);
  bad.set(bytes);
  new DataView(bad.buffer).setUint32(bytes.length, 999_999);
  bad.set(text('moov'), bytes.length + 4);
  assert.equal(stripVideoMetadata(bad.buffer), 0);
});
