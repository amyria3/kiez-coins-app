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

describe('Schutz gegen Raten (09.12.2026)', () => {
  it('konspirative Gruppe: ohne Namen, Einladung gültig', () => {
    const n = inviteNotice({ state: 'found', name: null, full: false, member: false }, 'welcome', 27);
    assert.equal(n.usable, true);
    assert.equal(n.params, undefined);
    assert.match(n.text, /nach dem Beitritt/);
    assert.match(n.text, /Nach der Anmeldung/);
  });
  it('konspirative Gruppe, voll: Warnung ohne Namen', () => {
    const n = inviteNotice({ state: 'found', name: null, full: true, member: false }, 'join', 27);
    assert.equal(n.variant, 'warning');
    assert.equal(n.params?.name, undefined);
  });
  it('Abrufgrenze: Grund und Wartezeit, Einladung bleibt gemerkt', () => {
    const n = inviteNotice({ state: 'limited' }, 'welcome', 27);
    assert.equal(n.variant, 'warning');
    assert.equal(n.usable, true);
    assert.equal(n.params?.anzahl, '6');
    assert.match(n.text, /in einer Stunde/);
    assert.doesNotMatch(n.text, /Versuche es noch (ein)?mal/i);
  });
});

describe('inviteNotice im Kalender (2026-12-30)', () => {
  it('spricht vom gemeinsamen Kalender, nicht von einer Gruppe', () => {
    const n = inviteNotice({ state: 'found', name: 'Familie', full: false, member: false }, 'join', 27, 'calendar');
    assert.equal(n.usable, true);
    assert.equal(n.params?.name, 'Familie');
    assert.match(n.text, /gemeinsamen Kalender/);
    assert.doesNotMatch(n.text, /Gruppe/);
  });
  it('voll: Warnung, nicht nutzbar', () => {
    const n = inviteNotice({ state: 'found', name: 'WG', full: true, member: false }, 'join', 27, 'calendar');
    assert.equal(n.variant, 'warning');
    assert.equal(n.usable, false);
    assert.equal(n.params?.max, '27');
  });
  it('schon dabei trotz voll: nutzbar', () => {
    assert.equal(inviteNotice({ state: 'found', name: 'WG', full: true, member: true }, 'join', 27, 'calendar').usable, true);
  });
  it('unbekannter Code: Grund ohne „Gruppe“', () => {
    const n = inviteNotice({ state: 'unknown' }, 'join', 27, 'calendar');
    assert.equal(n.usable, false);
    assert.match(n.text, /Kalender gelöscht/);
  });
  it('Abrufgrenze: derselbe Text wie bei Gruppen', () => {
    assert.deepEqual(inviteNotice({ state: 'limited' }, 'welcome', 27, 'calendar'), inviteNotice({ state: 'limited' }, 'welcome', 27));
  });
});
