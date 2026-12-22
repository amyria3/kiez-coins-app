import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { FACE_MARK, FACE_SEEN, faceExpression, faceMessage, parseFacePage, type FaceScores } from '../src/data/faceExpression';

const seen = (scores: FaceScores, faceFrames = 16, frames = 16) => faceExpression({ frames, faceFrames, scores });

describe('Sichtbarer Ausdruck aus der Messung', () => {
  it('niemand, wenn zu wenige Bilder ein Gesicht zeigen', () => {
    assert.equal(seen({ mouthSmileLeft: 0.9, mouthSmileRight: 0.9 }, 3, 16), 'niemand');
    assert.equal(seen({}, 0, 0), 'niemand');
  });
  it('ruhig, wenn nichts über der Schwelle liegt', () => {
    assert.equal(seen({ mouthSmileLeft: 0.2, mouthSmileRight: 0.2, jawOpen: 0.1, eyeBlinkLeft: 0.1, eyeBlinkRight: 0.1 }), 'ruhig');
  });
  it('Lächeln, Augen zu, Mund auf', () => {
    assert.equal(seen({ mouthSmileLeft: 0.7, mouthSmileRight: 0.6 }), 'laecheln');
    assert.equal(seen({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.75 }), 'augen-zu');
    assert.equal(seen({ jawOpen: 0.6 }), 'mund-auf');
  });
  it('Zwinkern nur mit einem Auge', () => {
    assert.equal(seen({ eyeBlinkLeft: 0.85, eyeBlinkRight: 0.1 }), 'zwinkern');
  });
  it('der deutlichste Ausdruck gewinnt', () => {
    assert.equal(seen({ mouthSmileLeft: 0.5, mouthSmileRight: 0.5, jawOpen: 0.9 }), 'mund-auf');
  });
  it('Werte außerhalb 0 bis 1 werden begrenzt', () => {
    assert.equal(seen({ tongueOut: 7, mouthSmileLeft: 0.5, mouthSmileRight: 0.5 }), 'zunge');
    assert.equal(seen({ jawOpen: Number.NaN }), 'ruhig');
  });
});

describe('Nachricht der Messseite', () => {
  it('nimmt Text und Objekt, lässt Fremdes weg', () => {
    assert.deepEqual(parseFacePage('{"kiezGesicht":"kamera"}'), { kiezGesicht: 'kamera' });
    assert.equal(parseFacePage('kein json'), null);
    assert.equal(parseFacePage({ anderes: 1 }), null);
  });
  it('Fehlergrund ist immer einer der drei', () => {
    assert.deepEqual(parseFacePage({ kiezGesicht: 'fehler', grund: 'erlaubnis' }), { kiezGesicht: 'fehler', grund: 'erlaubnis' });
    assert.deepEqual(parseFacePage({ kiezGesicht: 'fehler', grund: '<b>' }), { kiezGesicht: 'fehler', grund: 'laden' });
  });
  it('Messung behält nur bekannte Blendshapes', () => {
    const m = parseFacePage({ kiezGesicht: 'fertig', messung: { frames: 12.7, faceFrames: 10, scores: { jawOpen: 0.5, bild: 'x', foo: 1 } } });
    assert.deepEqual(m, { kiezGesicht: 'fertig', messung: { frames: 12, faceFrames: 10, scores: { jawOpen: 0.5 } } });
  });
});

it('Nachricht an den Kater nennt nur den Ausdruck, mit Markierung', () => {
  assert.equal(faceMessage('laecheln'), '[Kamera] Mein Gerät sieht: ein Lächeln.');
  assert.ok(faceMessage('niemand').startsWith(FACE_MARK));
  for (const e of Object.keys(FACE_SEEN)) assert.ok(FACE_SEEN[e as keyof typeof FACE_SEEN].length > 0);
});
