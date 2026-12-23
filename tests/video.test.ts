import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { videoSize, videoType } from '../supabase/functions/weiterposten/video';

/** Kleinste Datei mit moov › trak › tkhd (Version 0), Maße und Drehung wie in einer echten Aufnahme */
function movie(width: number, height: number, turned: boolean): Uint8Array {
  const tkhd = new Uint8Array(8 + 84);
  const t = new DataView(tkhd.buffer);
  t.setUint32(0, tkhd.length);
  tkhd.set([...'tkhd'].map((c) => c.charCodeAt(0)), 4);
  const matrix = 8 + 4 + 20 + 8 + 8;
  // a b u / c d v / x y w: gedreht um 90 Grad heißt a = 0, b = 1, c = -1, d = 0
  t.setInt32(matrix, turned ? 0 : 0x10000);
  t.setInt32(matrix + 4, turned ? 0x10000 : 0);
  t.setInt32(matrix + 12, turned ? -0x10000 : 0);
  t.setInt32(matrix + 16, turned ? 0 : 0x10000);
  t.setInt32(matrix + 32, 0x40000000);
  t.setUint32(matrix + 36, width * 65536);
  t.setUint32(matrix + 40, height * 65536);
  const box = (type: string, inner: Uint8Array) => {
    const out = new Uint8Array(8 + inner.length);
    new DataView(out.buffer).setUint32(0, out.length);
    out.set([...type].map((c) => c.charCodeAt(0)), 4);
    out.set(inner, 8);
    return out;
  };
  const ftyp = box('ftyp', new Uint8Array(8));
  const moov = box('moov', box('trak', tkhd));
  const all = new Uint8Array(ftyp.length + moov.length);
  all.set(ftyp);
  all.set(moov, ftyp.length);
  return all;
}

describe('Videos beim Weiterposten', () => {
  it('Maße aus der Bildspur', () => {
    assert.deepEqual(videoSize(movie(1080, 1920, false)), { width: 1080, height: 1920 });
  });

  it('Hochformat vom iPhone: gedrehte Spur, Maße getauscht', () => {
    assert.deepEqual(videoSize(movie(1920, 1080, true)), { width: 1080, height: 1920 });
  });

  it('Ohne Bildspur keine Maße', () => {
    assert.equal(videoSize(new Uint8Array(16)), undefined);
    assert.equal(videoSize(movie(0, 0, false)), undefined);
  });

  it('Dateiart aus der Endung', () => {
    assert.equal(videoType('a/b.mp4'), 'video/mp4');
    assert.equal(videoType('a/b.MOV'), 'video/quicktime');
    assert.equal(videoType('a/b.webm'), 'video/webm');
  });
});
