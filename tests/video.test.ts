import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { framedKey, framingsNeeded, parseWaiting, videoFrameSize, videoSize, videoType, waitingMark } from '../supabase/functions/weiterposten/video';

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

describe('Rahmen um Videos', () => {
  const even = (n: number) => n % 2 === 0;
  it('Querformat: volle Breite, Folie wächst mit, alles gerade', () => {
    const f = videoFrameSize(1920, 1080, true, false);
    assert.equal(f.W, 1080);
    assert.equal(f.x, 1080 - f.x - f.w);
    for (const n of [f.H, f.x, f.y, f.w, f.h]) assert.ok(even(n), `${n} ungerade`);
    assert.ok(Math.abs(f.w / f.h - 16 / 9) < 0.01);
  });
  it('Hochformat 9:16: volle Breite, Folie bleibt unter 9:16', () => {
    const f = videoFrameSize(1080, 1920, true, false);
    assert.equal(f.w, 948);
    assert.ok(f.H <= 1920);
  });
  it('Höher als 9:16: Folie genau 9:16, Video wird schmaler und bleibt mittig', () => {
    const f = videoFrameSize(1080, 2400, true, false);
    assert.equal(f.H, 1920);
    assert.ok(f.w < 948);
    assert.ok(Math.abs(f.w / f.h - 1080 / 2400) < 0.01);
    assert.equal(f.x, 1080 - f.x - f.w);
  });
  it('Kopf auf 75 % der Höhe bei Fotos', () => {
    assert.equal(videoFrameSize(1, 1, true, false).y, 138);
    assert.equal(videoFrameSize(1, 1, false, false).y, 66);
  });
  it('Gerahmtes Video im eigenen Ordner, immer mp4', () => {
    assert.equal(framedKey('a1/b2.mov'), 'rahmen/a1/b2.mp4');
    assert.equal(framedKey('a1/b2.mov', true), 'rahmen/a1/b2-reel.mp4');
  });
  it('Reel: Folie genau 9:16, Kopf, Video und Rand mittig', () => {
    for (const [vw, vh] of [[1920, 1080], [1080, 1920], [1080, 2400], [1000, 1000]]) {
      for (const head of [true, false]) {
        const f = videoFrameSize(vw, vh, head, !head, true);
        const plain = videoFrameSize(vw, vh, head, !head);
        assert.equal(f.H, 1920);
        assert.deepEqual([f.w, f.h, f.x, f.foot], [plain.w, plain.h, plain.x, plain.foot]);
        assert.equal(f.y - f.top, plain.y);
        assert.ok(Math.abs(f.top - (f.H - f.y - f.h - f.foot)) <= 2, 'oben und unten gleich viel Papier');
        for (const n of [f.top, f.y, f.h]) assert.ok(even(n), `${n} ungerade`);
      }
    }
  });
  it('Welche Fassungen der Workflow baut', () => {
    assert.deepEqual(framingsNeeded([0, 2], ['bluesky', 'instagram']), [
      { slot: 0, plain: true, reel: true },
      { slot: 2, plain: true, reel: false },
    ]);
    assert.deepEqual(framingsNeeded([1, 2], ['facebook']), [{ slot: 1, plain: false, reel: true }]);
    assert.deepEqual(framingsNeeded([0], ['telegram']), [{ slot: 0, plain: true, reel: false }]);
    assert.deepEqual(framingsNeeded([], ['instagram']), []);
  });
  it('Vermerk für wartende Weiterposts hin und zurück', () => {
    const w = { watermark: false, showcase: '42521682-cb54-400c-aedf-8f3aa9edb2ca', at: 1798052805089 };
    assert.deepEqual(parseWaiting(waitingMark(w)), w);
    assert.deepEqual(parseWaiting(waitingMark({ ...w, showcase: null })), { ...w, showcase: null });
    assert.equal(parseWaiting('Anmeldung hat nicht geklappt'), null);
    assert.equal(parseWaiting(null), null);
  });
});
