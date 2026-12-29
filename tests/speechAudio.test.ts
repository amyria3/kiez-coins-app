// Tonrechnung der eigenen Spracherkennung im Kalender (apps/kalender/lib/speechAudio.ts, 2026-12-29)
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MAX_MS, SILENCE_MS, fromDecibel, fromWav, level, louder, sentenceDone, pcm16, to16kHz, toMono, wav, withoutNoise } from '../apps/kalender/lib/speechAudio';

test('16 kHz bleibt, wie es ist, Stücke werden aneinandergehängt', () => {
  const out = to16kHz([new Float32Array([0.1, 0.2]), new Float32Array([0.3])], 16000);
  assert.deepEqual(Array.from(out).map((x) => Math.round(x * 10) / 10), [0.1, 0.2, 0.3]);
});

test('48 kHz wird auf ein Drittel gemittelt', () => {
  const out = to16kHz([new Float32Array([0.3, 0.3, 0.3, 0.6, 0.6, 0.6])], 48000);
  assert.equal(out.length, 2);
  assert.ok(Math.abs(out[0] - 0.3) < 1e-6 && Math.abs(out[1] - 0.6) < 1e-6);
});

test('Pegel ist der RMS-Wert', () => {
  assert.ok(Math.abs(level(new Float32Array([0.5, -0.5])) - 0.5) < 1e-6);
  assert.equal(level(new Float32Array([])), 0);
});

test('Satzende: erst nach dem ersten Wort und kurzer Stille', () => {
  const t0 = 1_000_000;
  // Noch niemand hat gesprochen: nicht abschneiden
  assert.equal(sentenceDone(null, null, t0, t0 + 5000), false);
  // Gesprochen, eben noch laut
  assert.equal(sentenceDone(t0 + 500, t0 + 2000, t0, t0 + 2000 + SILENCE_MS - 1), false);
  // Gesprochen, dann still
  assert.equal(sentenceDone(t0 + 500, t0 + 2000, t0, t0 + 2000 + SILENCE_MS), true);
  // Höchstdauer
  assert.equal(sentenceDone(null, null, t0, t0 + MAX_MS), true);
});

test('toMono mittelt abwechselnd abgelegte Kanäle', () => {
  assert.deepEqual(Array.from(toMono(new Float32Array([0.5, -0.5, 1, 0]), 2)), [0, 0.5]);
  const mono = new Float32Array([0.1, 0.2]);
  assert.equal(toMono(mono, 1), mono);
});

test('withoutNoise: Geräusch-Beschreibungen sind kein Satz', () => {
  assert.equal(withoutNoise('*shriek*'), '');
  assert.equal(withoutNoise(' [Musik] '), '');
  assert.equal(withoutNoise('(Applaus) ♪'), '');
  assert.equal(withoutNoise('Yoga auf 18 Uhr [Musik]'), 'Yoga auf 18 Uhr');
  assert.equal(withoutNoise('Zahnarzt absagen'), 'Zahnarzt absagen');
});

test('louder hebt leise Aufnahmen an, höchstens 30-fach', () => {
  const quiet = louder(new Float32Array([0.01, -0.02]));
  assert.ok(Math.abs(quiet[1] + 0.6) < 1e-6);
  const loud = new Float32Array([0.95]);
  assert.equal(louder(loud), loud);
  assert.ok(Math.abs(louder(new Float32Array([0.3]))[0] - 0.9) < 1e-6);
});

test('wav: Kopf und 16-Bit-Werte', () => {
  const bytes = wav(new Float32Array([0, 1, -1]), 16000);
  assert.equal(bytes.length, 44 + 6);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF');
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getInt16(46, true), 32767);
  assert.equal(view.getInt16(48, true), -32767);
});

test('pcm16: whisper.rn liest Rohdaten als 16-Bit-Werte', () => {
  const view = new DataView(pcm16(new Float32Array([0.5, -1, 2])));
  assert.equal(view.byteLength, 6);
  assert.equal(view.getInt16(0, true), 16384);
  assert.equal(view.getInt16(2, true), -32767);
  assert.equal(view.getInt16(4, true), 32767);
});

test('fromWav: liest zurück, was wav schreibt, auch mit Abschnitt vor „data“', () => {
  const plain = fromWav(wav(new Float32Array([0, 0.5, -0.5]), 16000));
  assert.equal(plain.rate, 16000);
  assert.deepEqual([...plain.audio].map((v) => Math.round(v * 100) / 100), [0, 0.5, -0.5]);
  const bytes = wav(new Float32Array([0.25]), 44100);
  const extra = new Uint8Array(bytes.length + 12);
  extra.set(bytes.subarray(0, 36), 0);
  extra.set([...'FLLR'].map((c) => c.charCodeAt(0)), 36);
  new DataView(extra.buffer).setUint32(40, 4, true);
  extra.set(bytes.subarray(36), 48);
  const padded = fromWav(extra);
  assert.equal(padded.rate, 44100);
  assert.equal(Math.round(padded.audio[0] * 100) / 100, 0.25);
});

test('fromDecibel: 0 dB ist voll, Stille und fehlende Werte sind 0', () => {
  assert.equal(fromDecibel(0), 1);
  assert.equal(Math.round(fromDecibel(-40) * 1000) / 1000, 0.01);
  assert.equal(fromDecibel(undefined), 0);
  assert.equal(fromDecibel(-Infinity), 0);
});
