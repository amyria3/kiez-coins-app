import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { armAutoCheck, clearAutoCheck, isAutoCheckArmed } from '../src/data/autoCheck';

describe('Von selbst abhaken', () => {
  it('läuft nur nach dem Tippen auf der Karte', () => {
    clearAutoCheck();
    assert.equal(isAutoCheckArmed('a'), false);
    armAutoCheck('a', 1000);
    assert.equal(isAutoCheckArmed('a', 2000), true);
  });
  it('mehrmals rendern liest nur, die Marke bleibt', () => {
    armAutoCheck('a', 1000);
    isAutoCheckArmed('a', 1100);
    assert.equal(isAutoCheckArmed('a', 1200), true);
  });
  it('nach dem Abhaken, Anhalten oder Verlassen startet keine zweite Wartezeit', () => {
    armAutoCheck('a', 1000);
    clearAutoCheck();
    assert.equal(isAutoCheckArmed('a', 1100), false);
  });
  it('gilt nur für dieselbe Erinnerung', () => {
    armAutoCheck('a', 1000);
    assert.equal(isAutoCheckArmed('b', 1500), false);
    assert.equal(isAutoCheckArmed(undefined, 1500), false);
  });
  it('verfällt nach einer Minute', () => {
    armAutoCheck('a', 0);
    assert.equal(isAutoCheckArmed('a', 61_000), false);
  });
});
