import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { labeledAt, navRoom } from '../src/lib/navRoom';

// Feed gewählt: Routine, Feed, Chats, Menü; mit Namen je 50 bis 60 breiter
const chips = [
  { selected: false, can: true, delta: 60 },
  { selected: true, can: true, delta: 40 },
  { selected: false, can: true, delta: 50 },
  { selected: false, can: true, delta: 45 },
];

describe('Nav: Raumregel', () => {
  it('reicht der Platz, tragen alle Knöpfe ihren Namen, der Rest verteilt sich', () => {
    const r = navRoom(300, 520, chips, 3);
    assert.equal(r.level, 'all');
    assert.equal(r.spread, Math.floor(((520 - 300 - 195) / 3) * 2) / 2);
  });
  it('sonst nur der gewählte', () => {
    const r = navRoom(300, 360, chips, 3);
    assert.equal(r.level, 'selected');
    assert.equal(r.spread, 6.5);
  });
  it('sonst keine Namen, die volle Breite verteilt sich auf die Abstände', () => {
    const r = navRoom(330, 343, chips, 3);
    assert.equal(r.level, 'none');
    assert.equal(r.spread, 4);
  });
  it('fehlt auch ohne Namen Platz, sagt over wie viel', () => {
    assert.deepEqual(navRoom(350, 343, chips, 3), { level: 'none', spread: 0, over: 7 });
  });
  it('ohne gewählten Knopf (Visitenkarte) springt die Leiste von allen Namen zu keinen', () => {
    const none = chips.map((c) => ({ ...c, selected: false }));
    assert.equal(navRoom(300, 360, none, 3).level, 'none');
  });
  it('ein Knopf, der keinen Namen tragen darf, bleibt ohne', () => {
    assert.equal(labeledAt('all', { selected: true, can: false }), false);
  });
});
