import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hiddenWhat, LEVEL_WORD, listWords, newlyPublic, publishConsequences, searchWarning, seenBecause } from '../src/data/privacy';

test('ein Wort je Stufe, Karten sind öffentlich', () => {
  assert.deepEqual(LEVEL_WORD, { public: 'Demokratisch', invite: 'Etwas exklusiver', hidden: 'Konspirativ', card: 'Nur per Link' });
});

test('Aufzählung mit Komma und „und“', () => {
  assert.equal(listWords(['A']), 'A');
  assert.equal(listWords(['A', 'B']), 'A und B');
  assert.equal(listWords(['A', 'B', 'C']), 'A, B und C');
});

test('Warnung im Muster „Alle, die …, sehen …“', () => {
  assert.equal(
    searchWarning(['phone'], 'card'),
    'Alle, die Deine Digitale Visitenkarte öffnen, sehen Deine Telefonnummer, auch ohne Anmeldung. Gib nur frei, was alle über Dich wissen sollen.',
  );
  assert.match(
    searchWarning(['phone', 'address'], 'web', undefined, 'auentee'),
    /^Alle, die Dein Schaufenster in der App oder auf Deiner Webseite unter kiezcoins\.de\/s\/auentee öffnen, sehen Deine Adresse und Deine Telefonnummer, auch ohne Anmeldung\./,
  );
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
  assert.match(seenBecause(['Telefonnummer'], 'shareLink') ?? '', /über ihren Link geöffnet/);
  assert.equal(seenBecause([], 'owner'), null);
});

test('Folgen: erst je Angabe, dann für alle; KI immer, Suchmaschinen nur beim Schaufenster', () => {
  const card = publishConsequences(['phone', 'address'], 'card');
  assert.match(card[0], /vor der Tür/);
  assert.match(card[1], /Telefonnummern/);
  assert.ok(card.some((l) => /Gemini/.test(l)));
  assert.ok(card.some((l) => /Digitale Visitenkarten für Google und andere Suchmaschinen als „nicht aufnehmen“/.test(l)));
  assert.ok(publishConsequences(['email'], 'web').some((l) => /nach 30 Tagen mit dieser Einstellung/.test(l)));
  // Stand der Einstellung wird genannt, wenn bekannt (Daria, 07.12.2026)
  assert.match(publishConsequences(['phone'], 'web', undefined, true).at(-1)!, /ist an: .* lesen diese Telefonnummer nach 30 Tagen/);
  assert.match(publishConsequences(['phone'], 'web', undefined, false).at(-1)!, /ist aus: .* bekommen diese Telefonnummer nicht/);
});
