import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { appVisitenkarte, vcard } from '../api/_visitenkarte.mjs';
import { cardOnlyLinkList, cleanCardKey, pageFields, withCardKey } from '../src/data/cardOnly.mjs';

const KEY = '0123456789abcdef';

describe('Angaben nur auf der Visitenkarte', () => {
  it('nimmt nur gültige Schlüssel', () => {
    assert.equal(cleanCardKey(KEY), KEY);
    assert.equal(cleanCardKey(KEY.toUpperCase()), KEY);
    assert.equal(cleanCardKey([KEY]), KEY);
    assert.equal(cleanCardKey('abc'), undefined);
    assert.equal(cleanCardKey('0123456789abcdeg'), undefined);
    assert.equal(cleanCardKey(undefined), undefined);
  });

  it('hängt den Schlüssel an die Adresse', () => {
    assert.equal(withCardKey('https://kiezcoins.de/s/x/visitenkarte', KEY), `https://kiezcoins.de/s/x/visitenkarte?k=${KEY}`);
    assert.equal(withCardKey('https://kiezcoins.de/s/x/visitenkarte?via=karte', KEY), `https://kiezcoins.de/s/x/visitenkarte?via=karte&k=${KEY}`);
    assert.equal(withCardKey('https://kiezcoins.de/s/x/visitenkarte', undefined), 'https://kiezcoins.de/s/x/visitenkarte');
    // Längster Link für QR-Code und NFC-Sticker: Kurzname mit 40 Zeichen
    assert.ok(withCardKey(`https://kiezcoins.de/s/${'a'.repeat(40)}/visitenkarte?via=karte`, KEY).length <= 110);
  });

  it('zeigt auf der Seite nichts, was nur auf der Karte steht', () => {
    const s = {
      address: 'Hauptstr. 1',
      coords: { latitude: 1, longitude: 2 },
      email: 'a@b.de',
      phone: '0341',
      links: ['https://a.de', 'https://instagram.com/x'],
      cardOnly: ['address', 'phone'],
      cardOnlyLinks: ['https://instagram.com/x'],
    };
    const page = pageFields(s);
    assert.equal(page.address, undefined);
    assert.equal(page.coords, undefined);
    assert.equal(page.phone, undefined);
    assert.equal(page.email, 'a@b.de');
    assert.deepEqual(page.links, ['https://a.de']);
    const open = { ...s, cardOnly: [], cardOnlyLinks: [] };
    assert.equal(pageFields(open), open);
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
