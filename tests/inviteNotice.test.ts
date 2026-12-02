import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { inviteNotice } from '../src/data/inviteNotice';

describe('Meldung zum Einladungslink', () => {
  it('nennt die Gruppe und was nach der Anmeldung passiert', () => {
    const n = inviteNotice({ state: 'found', name: 'Party-Party', full: false, member: false }, 'welcome', 27);
    assert.equal(n.variant, 'info');
    assert.equal(n.usable, true);
    assert.equal(n.params?.name, 'Party-Party');
    assert.match(n.text, /Nach der Anmeldung/);
  });
  it('auf „Gruppe beitreten“ ohne den Satz zur Anmeldung', () => {
    const n = inviteNotice({ state: 'found', name: 'X', full: false, member: false }, 'join', 27);
    assert.doesNotMatch(n.text, /Anmeldung/);
  });
  it('unbekannter Code: Warnung mit Grund', () => {
    const n = inviteNotice({ state: 'unknown' }, 'welcome', 27);
    assert.equal(n.variant, 'warning');
    assert.equal(n.usable, false);
    assert.match(n.text, /gelöscht/);
    assert.doesNotMatch(n.text, /noch (ein)?mal/i);
  });
  it('volle Gruppe: Warnung mit Grund, für Mitglieder nicht', () => {
    assert.equal(inviteNotice({ state: 'found', name: 'X', full: true, member: false }, 'welcome', 27).variant, 'warning');
    assert.equal(inviteNotice({ state: 'found', name: 'X', full: true, member: true }, 'join', 27).variant, 'info');
  });
  it('ohne Verbindung: ohne Namen, Einladung bleibt', () => {
    const n = inviteNotice({ state: 'unavailable' }, 'welcome', 27);
    assert.equal(n.usable, true);
    assert.equal(n.params, undefined);
  });
});

it('volle Gruppe nennt die Grenze', () => {
  assert.match(inviteNotice({ state: 'found', name: 'X', full: true, member: false }, 'welcome', 27).params?.max ?? '', /27/);
});
