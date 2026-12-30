import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { outgoing, phonesIn, piecesOf, placeQuery, restore, toggle } from '../packages/daten/data/messagePrivacy';

const LABELS = { person: 'Person', phone: 'Telefon', mail: 'Mail', link: 'Link', word: 'Wort' };
const out = (msg: string) => outgoing(piecesOf(msg), LABELS);

describe('Vor dem Senden an Claude (Maria, 2026-12-30)', () => {
  it('Nummern, Mails und Links gehen nicht mit', () => {
    const o = out('Ruf an: 0176 123 45 678 oder +49 341 1234567, Mail an anna.w@example.de, Link https://meet.example.com/abc-def');
    assert.equal(o.text, 'Ruf an: [Telefon 1] oder [Telefon 2], Mail an [Mail 1], Link [Link 1]');
  });
  it('Datum und Uhrzeit bleiben', () => {
    assert.equal(out('Am 14.01.2027 um 19:30 im Saal 2').text, 'Am 14.01.2027 um 19:30 im Saal 2');
  });
  it('Namen aus Kopfzeile, Anrede, Gruß, auch einzeln an anderer Stelle', () => {
    const o = out('[29.12.26, 21:15] Ali Yilmaz: Hallo Esra, morgen 10 Uhr bei Ali? LG Sam');
    assert.equal(o.text, '[29.12.26, 21:15] [Person 1]: Hallo [Person 2], morgen 10 Uhr bei [Person 3]? LG [Person 4]');
    assert.equal(o.back['[Person 1]'], 'Ali Yilmaz');
    assert.equal(o.back['[Person 3]'], 'Ali');
  });
  it('Anrede mit Titel und zwei Namen nach „mit“', () => {
    assert.equal(out('Termin bei Dr. Weber, danach Kaffee mit Anna Schmidt').text, 'Termin bei Dr. [Person 1], danach Kaffee mit [Person 2]');
  });
  it('Gesundheitsangaben werden zu „Wort“', () => {
    assert.equal(out('Zahnarzttermin am Freitag, danach Physiotherapie').text, '[Wort 1] am Freitag, danach [Wort 2]');
  });
  it('Antippen entfernt ein Wort oder schickt es wieder mit', () => {
    let p = piecesOf('Treffen mit Mira am Montag');
    const mira = p.findIndex((x) => x.text === 'Mira');
    p = toggle(p, mira);
    assert.equal(outgoing(p, LABELS).text, 'Treffen mit [Wort 1] am Montag');
    p = toggle(p, mira);
    assert.equal(outgoing(p, LABELS).text, 'Treffen mit Mira am Montag');
  });
  it('Platzhalter in der Antwort wieder durch das Original', () => {
    const o = out('Zahnarzt bei Dr. Weber, Link https://x.de/a');
    assert.equal(restore('[Wort 1] bei Dr. [Person 1]', o.back), 'Zahnarzt bei Dr. Weber');
    assert.equal(restore('Wort 1 mit Person 1', o.back), 'Zahnarzt mit Weber');
    assert.equal(restore('[Link 1]', o.back), 'https://x.de/a');
  });
});

describe('Keine Namen erfinden', () => {
  it('„Hallo zusammen“ und „Liebe Grüße euch“ bleiben', () => {
    const msg = 'Hallo zusammen, Elternabend am 14.01.2027. Liebe Grüße euch';
    assert.equal(out(msg).text, msg);
  });
  it('Gruß „Grüße, Mira“ und „Bis dann Tom“', () => {
    assert.equal(out('Morgen 9 Uhr. Grüße, Mira').text, 'Morgen 9 Uhr. Grüße, [Person 1]');
    assert.equal(out('Morgen 9 Uhr.\nLiebe Grüße, Ali Yilmaz').text, 'Morgen 9 Uhr.\nLiebe Grüße, [Person 1]');
    assert.equal(out('Liebe Nachbarn, Hoffest am 3.1.2027').text, 'Liebe Nachbarn, Hoffest am 3.1.2027');
    assert.equal(out('Morgen 9 Uhr. Bis dann Tom').text, 'Morgen 9 Uhr. Bis dann [Person 1]');
  });
});

describe('Nummer und Ort für den Termin', () => {
  it('Telefon aus der Nachricht', () => {
    assert.deepEqual(phonesIn('Ruf mich an: 0341 1234567. LG Esra'), ['0341 1234567']);
  });
  it('Ort als Suchtext ohne „bei“, Adresse bleibt wie sie ist', () => {
    assert.equal(placeQuery('Physiotherapie bei Dr. Weber'), 'Physiotherapie Dr. Weber');
    assert.equal(placeQuery('Schillerstraße 12'), undefined);
  });
});
