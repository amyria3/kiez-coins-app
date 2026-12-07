import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hiddenWhat, LEVEL_WORD, listWords, newlyPublic, publishConsequences, searchWarning, seenBecause } from '../src/data/privacy';

test('ein Wort je Stufe, Karten sind öffentlich', () => {
  assert.deepEqual(LEVEL_WORD, { public: 'Demokratisch', invite: 'Etwas exklusiver', hidden: 'Konspirativ', card: 'Öffentlich' });
});

test('Aufzählung mit Komma und „und“', () => {
  assert.equal(listWords(['A']), 'A');
  assert.equal(listWords(['A', 'B']), 'A und B');
  assert.equal(listWords(['A', 'B', 'C']), 'A, B und C');
});

test('Warnung nennt die Angaben und Suchmaschinen', () => {
  const one = searchWarning(['phone'], 'card');
  assert.match(one, /^Deine Telefonnummer steht dann für alle sichtbar auf Deiner Visitenkarte, auch ohne Anmeldung\./);
  assert.match(one, /Suchmaschinen bekommen sie nicht/);
  const many = searchWarning(['phone', 'address']);
  assert.match(many, /^Deine Adresse und Deine Telefonnummer stehen dann für alle sichtbar auf Deiner Webseite\./);
  assert.match(many, /Nach 30 Tagen können Suchmaschinen/);
});

test('nur neu Öffentliches löst die Warnung aus', () => {
  assert.deepEqual(newlyPublic({}, { email: { value: 'a@b.de' } }), ['email']);
  assert.deepEqual(newlyPublic({ email: { value: 'a@b.de' } }, { email: { value: 'a@b.de' } }), []);
  assert.deepEqual(newlyPublic({ email: { value: 'a@b.de', hidden: true } }, { email: { value: 'a@b.de' } }), ['email']);
  assert.deepEqual(newlyPublic({}, { email: { value: 'a@b.de', hidden: true }, phone: { value: ' ' } }), []);
  assert.deepEqual(newlyPublic({ phone: { value: '1' } }, { phone: { value: '2' }, address: { value: 'Weg 1' } }), ['address', 'phone']);
});

test('Satz „Du siehst …, weil …“', () => {
  const what = hiddenWhat({ email: true, phone: true, address: false }, ['phone', 'email', 'address'], 2);
  assert.deepEqual(what, ['E-Mail-Adresse', 'Telefonnummer', '2 Links']);
  assert.equal(
    seenBecause(what, 'founder', 'Auentee'),
    'Du siehst E-Mail-Adresse, Telefonnummer und 2 Links, weil Du berechtigt bist. Du bist: Gründer:in von Auentee. Für alle anderen ist das ausgeblendet.',
  );
  assert.match(seenBecause(['Telefonnummer'], 'shareLink') ?? '', /über einen Teilen-Link geöffnet/);
  assert.equal(seenBecause([], 'owner'), null);
});

test('Folgen: erst je Angabe, dann für alle; Suchmaschinen nur beim Schaufenster', () => {
  const card = publishConsequences(['phone', 'address'], 'card');
  assert.match(card[0], /vor der Tür/);
  assert.match(card[1], /Telefonnummern/);
  assert.ok(!card.some((l) => /Suchmaschinen/.test(l)));
  assert.ok(publishConsequences(['email'], 'web').some((l) => /Nach 30 Tagen/.test(l)));
});
