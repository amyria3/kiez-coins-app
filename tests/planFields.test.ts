import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { endAfter, suggestedMin } from '../packages/daten/data/reminderPlan';

// Maria Arkadieff, 2026-12-29: „als Maximum 30 Minuten … sagt dann mindestens 25, Maximum 30“
describe('Mindestdauer zur Höchstdauer', () => {
  it('30 Min. → 25 Min.', () => assert.equal(suggestedMin(30), 25));
  it('1,5 Std. → 75 Min.', () => assert.equal(suggestedMin(90), 75));
  it('15 Min. → 10 Min.', () => assert.equal(suggestedMin(15), 10));
  it('unter 10 Min. bleibt fest', () => assert.equal(suggestedMin(5), null));
});

it('Ende aus Beginn und Dauer (Apps sperren bei „Feste Uhrzeit“)', () => {
  assert.equal(endAfter('14:00', 120), '16:00');
  assert.equal(endAfter('9:15', 45), '10:00');
  assert.equal(endAfter('23:30', 60), '0:30');
});
