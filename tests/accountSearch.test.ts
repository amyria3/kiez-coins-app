import { test } from 'node:test';
import assert from 'node:assert/strict';

import { markHits, matchRow, searchWords, snippet } from '../src/data/accountSearch';
import pages from '../src/data/kontoSuche.json';

test('zu kurze Suche hat keine Wörter', () => {
  assert.deepEqual(searchWords(' a '), []);
  assert.deepEqual(searchWords('Push  an'), ['push', 'an']);
});

test('Groß- und Kleinschreibung, Akzente und ß zählen nicht', () => {
  assert.equal(matchRow(searchWords('uber'), ['Über KiezCoins'], []), true);
  assert.equal(matchRow(searchWords('strasse'), ['Straße'], []), true);
});

test('Treffer in der Zeile selbst lässt die Zeile, wie sie ist', () => {
  assert.equal(matchRow(searchWords('funk'), ['Funktionen', '5 von 12 an'], ['Kalender nutzen']), true);
});

test('Treffer auf der Seite liefert einen Ausschnitt', () => {
  assert.equal(matchRow(searchWords('kalender'), ['Funktionen'], ['Weiterposten nutzen', 'Kalender nutzen']), 'Kalender nutzen');
});

test('jedes Wort muss vorkommen, auch verteilt auf Zeile und Seite', () => {
  assert.equal(matchRow(searchWords('funktionen kalender'), ['Funktionen'], ['Kalender nutzen']), 'Kalender nutzen');
  assert.equal(matchRow(searchWords('kalender sticker'), ['Funktionen'], ['Kalender nutzen']), false);
});

test('Ausschnitt aus langem Text beginnt an einer Wortgrenze vor dem Treffer', () => {
  const long = 'Um 8:00 kommt ein Tagesplan mit allem, was heute ansteht, aber nur an Tagen, an denen etwas ansteht. Dazu vor jedem Termin mit Uhrzeit und jeder Frist.';
  const s = snippet(long, long.indexOf('Termin'));
  assert.ok(s.startsWith('… '), s);
  assert.ok(s.includes('Termin'), s);
  assert.ok(s.length <= 64 + 4, s);
});

test('Index der Seiten ist erzeugt und enthält bekannte Texte', () => {
  const all = pages as Record<string, string[]>;
  assert.ok(all.funktionen.includes('Kalender nutzen'));
  assert.ok(!Object.values(all).some((list) => list.some((s) => /[{}]/.test(s))));
});

test('bei gleich vielen Wörtern gewinnt der Text, der mit dem Wort beginnt', () => {
  assert.equal(matchRow(searchWords('kalender'), ['Funktionen'], ['Apple Kalender', 'Kalender nutzen']), 'Kalender nutzen');
});

test('vor dem gefundenen Wort steht etwas Zusammenhang', () => {
  const long = 'Dein Profil ist 3 Monate lang unsichtbar. Du bekommst in dieser Zeit keine Push-Nachrichten. Danach ist Dein Konto von selbst wieder aktiv.';
  const s = snippet(long, long.indexOf('Push'));
  assert.ok(/^… \S.*\sPush/.test(s), s);
});

test('markiert das gefundene Stück, auch mit Akzent und ß', () => {
  assert.deepEqual(markHits('Kalender nutzen', searchWords('kal')), [
    { text: 'Kal', hit: true },
    { text: 'ender nutzen', hit: false },
  ]);
  assert.deepEqual(markHits('Über Straße', searchWords('uber strasse')), [
    { text: 'Über', hit: true },
    { text: ' ', hit: false },
    { text: 'Straße', hit: true },
  ]);
  assert.deepEqual(markHits('Push an', []), [{ text: 'Push an', hit: false }]);
});
