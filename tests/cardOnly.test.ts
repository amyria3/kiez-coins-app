import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { appVisitenkarte, vcard } from '../api/_visitenkarte.mjs';
import { cardOnlyLinkList, cleanCardKey, isCardShareToken, withCardKey } from '../src/data/cardOnly.mjs';

const KEY = '0123456789abcdef';

describe('Angaben nur auf der Visitenkarte', () => {
  it('nimmt nur gültige Schlüssel', () => {
    assert.equal(cleanCardKey(KEY), KEY);
    assert.equal(cleanCardKey(KEY.toUpperCase()), KEY);
    assert.equal(cleanCardKey([KEY]), KEY);
    assert.equal(cleanCardKey('abc'), undefined);
    assert.equal(cleanCardKey('0123456789abcdeg'), undefined);
    assert.equal(cleanCardKey(undefined), undefined);
    assert.equal(isCardShareToken('a'.repeat(64)), true);
    assert.equal(isCardShareToken(KEY), false);
  });

  it('hängt den Schlüssel an die Adresse', () => {
    assert.equal(withCardKey('https://kiezcoins.de/s/x/visitenkarte', KEY), `https://kiezcoins.de/s/x/visitenkarte?k=${KEY}`);
    assert.equal(withCardKey('https://kiezcoins.de/s/x/visitenkarte?via=karte', KEY), `https://kiezcoins.de/s/x/visitenkarte?via=karte&k=${KEY}`);
    assert.equal(withCardKey('https://kiezcoins.de/s/x/visitenkarte', undefined), 'https://kiezcoins.de/s/x/visitenkarte');
    // Längster Link für QR-Code und NFC-Sticker: Kurzname mit 40 Zeichen
    assert.ok(withCardKey(`https://kiezcoins.de/s/${'a'.repeat(40)}/visitenkarte?via=karte`, KEY).length <= 110);
  });

  it('merkt sich Links nach Wortlaut, ohne leere und doppelte', () => {
    assert.deepEqual(cardOnlyLinkList(['https://a.de', ' https://b.de ', '', 'https://b.de'], [false, true, true, true]), ['https://b.de']);
  });

  it('gibt den Schlüssel an die Karte in der App und in die vCard weiter', () => {
    assert.equal(appVisitenkarte('x-y', { via: 'karte', key: KEY }), `https://app.kiezcoins.de/s/x-y/visitenkarte?via=karte&k=${KEY}`);
    assert.equal(appVisitenkarte('x-y', { key: 'falsch' }), 'https://app.kiezcoins.de/s/x-y/visitenkarte');
    const card = vcard({ name: 'X', slug: 'x-y', card_key: KEY }, {}, new Date('2026-12-01T10:00:00Z'));
    assert.match(card, new RegExp(`item1\\.URL:https://kiezcoins\\.de/s/x-y/visitenkarte\\?k=${KEY}`));
    assert.match(vcard({ name: 'X', slug: 'x-y' }), /item1\.URL:https:\/\/kiezcoins\.de\/s\/x-y\/visitenkarte\r?\n/);
  });
});

describe('Hinweis auf dem ersten Gerät (Maria Arkadieff, 2026-12-09)', () => {
  it('meldet nur, was später fehlt', async () => {
    const { showsMoreThan } = await import('../src/data/cardOnly.mjs');
    const later = { email: null, phone: null, links: ['https://a.example'] };
    assert.equal(showsMoreThan({ email: 'a@b.example', phone: null, links: ['https://a.example'] }, later), true);
    assert.equal(showsMoreThan({ email: null, phone: null, links: ['https://a.example', 'https://b.example'] }, later), true);
    assert.equal(showsMoreThan({ email: null, phone: ' ', links: ['https://a.example'] }, later), false);
    assert.equal(showsMoreThan({ email: 'a@b.example' }, { email: 'a@b.example' }), false);
    assert.equal(showsMoreThan({ address: 'Auenstraße 12' }, null), true);
    assert.equal(showsMoreThan(null, later), false);
  });
});
