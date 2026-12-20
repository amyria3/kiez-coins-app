import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { accountPart, changedKeysOf, combine } from '../src/data/featuresAccount';

describe('Funktionswahl am Konto', () => {
  const device = {
    hidden: { groups: true },
    standard: 'private',
    katerSounds: { reminders: false, hello: true },
  };

  it('lässt die Katerlaute am Gerät', () => {
    assert.deepEqual(accountPart(device), { hidden: { groups: true }, standard: 'private' });
  });

  it('nimmt beim leeren Konto den Stand vom Gerät und lädt ihn hoch', () => {
    assert.deepEqual(combine(device, null), { state: device, upload: true });
  });

  it('nimmt sonst das Konto, die Katerlaute aber vom Gerät', () => {
    const account = { hidden: { kiez: true }, standard: 'kiez', katerSounds: { reminders: true, hello: false } };
    assert.deepEqual(combine(device, account), {
      state: { hidden: { kiez: true }, standard: 'kiez', katerSounds: { reminders: false, hello: true } },
      upload: false,
    });
  });

  it('behält, was vor der Antwort des Kontos geändert wurde, und lädt es hoch', () => {
    const account = { hidden: { kiez: true }, standard: 'kiez' };
    assert.deepEqual(combine(device, account, ['standard']), {
      state: { hidden: { kiez: true }, standard: 'private', katerSounds: { reminders: false, hello: true } },
      upload: true,
    });
  });

  it('lädt nicht hoch, wenn vorher nur Katerlaute geändert wurden', () => {
    assert.equal(combine(device, {}, ['katerSounds']).upload, false);
  });

  it('nimmt keinen kaputten Stand vom Konto', () => {
    assert.equal(combine(device, [1, 2]).upload, true);
    assert.equal(combine(device, 'x').upload, true);
  });

  it('findet geänderte Schlüssel', () => {
    assert.deepEqual(changedKeysOf({ a: { x: 1 }, b: 1 }, { a: { x: 2 }, b: 1, c: true }), ['a', 'c']);
  });
});
