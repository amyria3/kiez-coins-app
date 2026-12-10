import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import {
  MAX_STICKERS_ON_PHOTO,
  STICKER_MAX,
  STICKER_MIN,
  cleanSticker,
  newSticker,
  newStickerPath,
  normalizeAngle,
  parseStickers,
  resizeAndTurn,
  stickersField,
} from '../src/data/stickerPlacement';

const USER = '0b6f6f5e-8f1c-4c1a-9d43-2d2b1c7e9a10';
const s = (over = {}) => ({ path: `${USER}/a.png`, x: 0.5, y: 0.5, s: 0.3, r: 0, ...over });

describe('Eigene Sticker auf dem Foto (2026-12-10)', () => {
  it('hält Lage, Größe und Drehung im erlaubten Bereich', () => {
    const c = cleanSticker(s({ x: 1.4, y: -0.2, s: 2, r: 190 }));
    assert.deepEqual(c, { path: `${USER}/a.png`, x: 1, y: 0, s: STICKER_MAX, r: -170 });
    assert.equal(cleanSticker(s({ s: 0.01 })).s, STICKER_MIN);
  });

  it('dreht in den Bereich -180 bis 180', () => {
    assert.equal(normalizeAngle(270), -90);
    assert.equal(normalizeAngle(-540), 180);
    assert.equal(normalizeAngle(45), 45);
  });

  it('setzt neue Sticker mittig, leicht versetzt und schief', () => {
    const first = newSticker('p.png', [], 0);
    const second = newSticker('p.png', [first], 1);
    assert.equal(first.x, 0.5);
    assert.ok(second.x > first.x && second.y > first.y);
    assert.equal(first.r, -12);
    assert.equal(second.r, 12);
  });

  it('liest nur gültige Einträge, aus Text oder Liste', () => {
    const list = [s(), { path: '', x: 0, y: 0, s: 0.3, r: 0 }, { path: 'x.png', x: 'a' }, null];
    assert.equal(parseStickers(list).length, 1);
    assert.equal(parseStickers(JSON.stringify(list)).length, 1);
    assert.deepEqual(parseStickers('kein json'), []);
    assert.deepEqual(parseStickers(undefined), []);
    assert.equal(parseStickers(Array.from({ length: 20 }, () => s())).length, MAX_STICKERS_ON_PHOTO);
  });

  it('wächst und dreht mit dem Griff', () => {
    const turned = resizeAndTurn(s(), { x: 10, y: 0 }, { x: 0, y: 20 });
    assert.equal(turned.s, 0.6);
    assert.equal(turned.r, 90);
  });

  it('schreibt eine leere Liste als null', () => {
    assert.equal(stickersField([]), null);
    assert.equal(stickersField(undefined), null);
    assert.equal(stickersField([s()])?.length, 1);
  });

  it('benennt Dateien so, wie die Datenbank sie annimmt', () => {
    const path = newStickerPath(USER, 1765360000000, 0.5);
    assert.match(path, /^[0-9a-f-]{36}\/[0-9a-z_-]{1,60}\.(png|webp)$/);
  });
});
