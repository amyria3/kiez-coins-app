import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { cardContact, isPersonSlug, personCardLinks, splitName, suggestPersonSlug } from '../src/data/teamCard.mjs';
import { contactCardForViewer, showcaseVcard } from '../src/data/vcard.mjs';

const KEY = '0123456789abcdef';
const SHARE_TOKEN = 'a'.repeat(64);

describe('Visitenkarte pro Person', () => {
  it('schlägt den Vornamen als Kurznamen vor', () => {
    assert.equal(suggestPersonSlug('Mia Muster'), 'mia');
    assert.equal(suggestPersonSlug('Jürgen Groß'), 'juergen');
    assert.equal(suggestPersonSlug('  Zoë  '), 'zoe');
    assert.equal(suggestPersonSlug('Anne-Marie Weiß'), 'anne-marie');
    // Zu kurz oder belegt: der ganze Name
    assert.equal(suggestPersonSlug('J Doe'), 'j-doe');
    assert.equal(suggestPersonSlug('Karte Blanche'), 'karte-blanche');
    assert.equal(suggestPersonSlug(''), '');
    assert.ok(suggestPersonSlug('Maximiliane-Friederike Sonnenschein').length <= 20);
  });

  it('nimmt nur freie, gültige Kurznamen', () => {
    assert.ok(isPersonSlug('mia'));
    assert.ok(isPersonSlug('mia-2'));
    assert.ok(!isPersonSlug('m'));
    assert.ok(!isPersonSlug('-mia'));
    assert.ok(!isPersonSlug('Mia'));
    assert.ok(!isPersonSlug('visitenkarte'));
    assert.ok(!isPersonSlug('x-0123456789ab'));
    assert.ok(!isPersonSlug('a'.repeat(21)));
  });

  it('baut die Adressen nur aus dem 24-Stunden-Schlüssel', () => {
    const l = personCardLinks({ cardKey: SHARE_TOKEN });
    assert.ok(l);
    assert.equal(l.link, `https://kiezcoins.de/k/${SHARE_TOKEN}`);
    assert.equal(l.codeLink, `https://kiezcoins.de/k/${SHARE_TOKEN}?via=karte`);
    assert.equal(l.vcf, `https://kiezcoins.de/k/${SHARE_TOKEN}/kontakt.vcf`);
    // Passt auf einen NFC-Sticker NTAG213 (144 Byte)
    assert.ok(l.codeLink.length <= 144);
  });

  it('gibt ohne Link zur Digitalen Visitenkarte keine Adresse heraus (nur per Link, 09.12.2026)', () => {
    assert.equal(personCardLinks({ cardKey: '' }), null);
    assert.equal(personCardLinks({ cardKey: KEY }), null);
    assert.equal(personCardLinks({ cardKey: undefined }), null);
    const v = showcaseVcard({ name: 'Mia Muster', slug: '', standalone: true, person: { slug: 'mia', cardKey: '', name: 'Mia Muster', links: [] } });
    assert.ok(!v.includes('/karte/'));
    assert.ok(!v.includes('item1.URL'));
  });

  it('nimmt Kontakt der Person, sonst den des Schaufensters', () => {
    const shop = { email: 'hallo@shop.example', phone: '0341 1', links: ['https://shop.example', 'https://li.example/mia'] };
    assert.deepEqual(cardContact(shop, { email: ' mia@shop.example ', phone: '', links: ['https://li.example/mia'] }), {
      email: 'mia@shop.example',
      phone: '0341 1',
      links: ['https://li.example/mia', 'https://shop.example'],
    });
    assert.deepEqual(cardContact(shop, null), { email: shop.email, phone: shop.phone, links: shop.links });
  });

  it('lässt private Kontakte beim Speichern ohne Eigentümerzugriff oder Kartenschlüssel weg', () => {
    const raw = {
      name: 'Lindenhof Werkstatt', slug: 'lindenhof', address: 'Privatstraße 1', email: 'privat@example.de',
      phone: '0176 123456', links: ['https://public.example', 'https://private.example'],
      cardOnly: ['address', 'email', 'phone'], cardOnlyLinks: ['https://private.example'],
      person: {
        slug: 'mia', cardKey: '', name: 'Mia Muster', email: 'mia@example.de', phone: '0176 654321',
        links: ['https://mia.example', 'https://private.example'], hidden: ['email', 'phone'], hiddenLinks: ['https://private.example'],
      },
    };
    const publicCard = contactCardForViewer(raw);
    assert.equal(publicCard.address, undefined);
    assert.equal(publicCard.email, undefined);
    assert.equal(publicCard.phone, undefined);
    assert.deepEqual(publicCard.links, ['https://public.example']);
    assert.equal(publicCard.person.email, undefined);
    assert.equal(publicCard.person.phone, undefined);
    assert.deepEqual(publicCard.person.links, ['https://mia.example']);
    assert.equal(publicCard.person.cardKey, '');

    assert.equal(contactCardForViewer({ ...raw, cardKey: KEY }).email, undefined);
    assert.equal(contactCardForViewer({ ...raw, cardKey: SHARE_TOKEN }).email, raw.email);
    assert.equal(contactCardForViewer(raw, true).person.email, raw.person.email);
  });

  it('teilt den Namen für die vCard', () => {
    assert.deepEqual(splitName('Mia Luise Muster'), { given: 'Mia Luise', family: 'Muster' });
    assert.deepEqual(splitName('Mia'), { given: 'Mia', family: '' });
  });

  it('schreibt die vCard auf die Person, mit dem Schaufenster als Firma', () => {
    const v = showcaseVcard(
      {
        name: 'Lindenhof Werkstatt',
        slug: 'lindenhof',
        email: 'hallo@lindenhof.example',
        links: ['https://lindenhof.example'],
        person: { slug: 'mia', cardKey: SHARE_TOKEN, name: 'Mia Muster', role: 'Inhaberin', email: 'mia@lindenhof.example', links: [] },
      },
      {},
      new Date('2026-12-01T10:00:00Z'),
    );
    assert.match(v, /\r\nN:Muster;Mia;;;\r\n/);
    assert.match(v, /\r\nFN:Mia Muster\r\n/);
    assert.match(v, /\r\nORG:Lindenhof Werkstatt\r\n/);
    assert.match(v, /\r\nTITLE:Inhaberin\r\n/);
    assert.match(v, /mia@lindenhof\.example/);
    assert.ok(!v.includes('hallo@lindenhof.example'));
    assert.ok(!v.includes('X-ABShowAs'));
    assert.ok(v.replace(/\r\n /g, '').includes(`https://kiezcoins.de/k/${SHARE_TOKEN}`));
  });

  it('Karte ohne Schaufenster: ohne Firma in der vCard, für andere nur Speichern', async () => {
    const { cardActions, cardFan } = await import('../src/data/cardActions.mjs');
    const v = showcaseVcard({ name: 'Mia Muster', slug: '', standalone: true, person: { slug: 'k-x', cardKey: SHARE_TOKEN, name: 'Mia Muster', links: [] } });
    assert.ok(!/\r\nORG:/.test(v));
    assert.ok(v.replace(/\r\n /g, '').includes(`https://kiezcoins.de/k/${SHARE_TOKEN}`));
    assert.deepEqual(cardActions({ viewer: 'guest', origin: 'link', standalone: true }), [{ id: 'saveContact', primary: true }]);
    assert.deepEqual(cardActions({ viewer: 'member', origin: 'link', standalone: true }), [{ id: 'saveContact', primary: true }]);
    assert.deepEqual(cardFan({ viewer: 'guest', origin: 'link', standalone: true }), { main: 'saveContact', items: [] });
  });
});

