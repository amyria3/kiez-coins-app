import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { createInParts, endsPart, firstSentence, partOf, partsToPublish, sentenceCut, splitParts } from '../src/data/textParts';

describe('Lange Texte auf mehrere Posts (2026-12-01)', () => {
  it('teilt nach je 10 Blättern', () => {
    const pages = Array.from({ length: 23 }, (_, i) => `Blatt ${i + 1}`);
    const parts = splitParts(pages);
    assert.deepEqual(parts.map((p) => p.length), [10, 10, 3]);
    assert.equal(parts[1][0], 'Blatt 11');
    assert.deepEqual(splitParts([]), [['']]);
  });

  it('kennt Post und Blatt', () => {
    assert.deepEqual(partOf(0), { part: 0, page: 0 });
    assert.deepEqual(partOf(9), { part: 0, page: 9 });
    assert.deepEqual(partOf(10), { part: 1, page: 0 });
    assert.equal(endsPart(9), true);
    assert.equal(endsPart(10), false);
    // Nach dem letzten möglichen Blatt geht kein Post mehr weiter
    assert.equal(endsPart(49), false);
  });

  it('endet am Satz, nie im Wort', () => {
    const text = 'Erster Satz. Zweiter Satz geht weiter und weiter';
    assert.equal(text.slice(0, sentenceCut(text, 40)), 'Erster Satz.');
    assert.equal(sentenceCut('ohne Satzende hier und da', 20), -1);
  });

  it('nimmt das letzte Satzende vor der Grenze, auch mit Anführungszeichen', () => {
    const text = 'Sie sagte: „Komm mit.“ Dann gingen wir. Und dann kam noch';
    assert.equal(text.slice(0, sentenceCut(text, 50)), 'Sie sagte: „Komm mit.“ Dann gingen wir.');
    assert.equal(text.slice(0, sentenceCut(text, 30)), 'Sie sagte: „Komm mit.“');
  });

  it('endet auch an einem Absatz ohne Punkt', () => {
    const text = 'Liste\nMehl\nZucker und Butter';
    assert.equal(text.slice(0, sentenceCut(text, 15)), 'Liste\nMehl');
  });

  it('Abkürzungen mitten im Satz gelten als Satzende, aber nur vor einem Leerzeichen', () => {
    // „z. B.“ bricht dort um, das ist hinnehmbar; „3.5“ nicht
    assert.equal(sentenceCut('Preis 3.5 Euro pro Stück', 20), -1);
  });

  it('findet den ersten ganzen Satz zum Nachrücken', () => {
    const text = 'Kurz. Dann mehr Text';
    assert.equal(text.slice(0, firstSentence(text)), 'Kurz.');
    assert.equal(firstSentence('noch kein Ende'), -1);
  });

  it('veröffentlicht erst ab 11 Blättern in Teilen, leere Blätter am Ende zählen nicht', () => {
    assert.equal(partsToPublish(['a', 'b']), null);
    assert.equal(partsToPublish([...Array(10).fill('a'), '', ' ']), null);
    assert.deepEqual(partsToPublish(Array(12).fill('a'))?.map((p) => p.length), [10, 2]);
  });

  it('legt die Teile vom letzten zum ersten an, jeder kennt den nächsten', async () => {
    const made: { pages?: string[]; series?: { part: number; count: number; nextId?: string } }[] = [];
    const first = await createInParts(Array.from({ length: 23 }, (_, i) => `${i + 1}`), async (pages, series) => {
      made.push({ pages, series });
      return `id-${series?.part}`;
    });
    assert.equal(first, 'id-1');
    assert.deepEqual(made.map((m) => m.series), [
      { part: 3, count: 3, nextId: undefined },
      { part: 2, count: 3, nextId: 'id-3' },
      { part: 1, count: 3, nextId: 'id-2' },
    ]);
    assert.equal(made[2].pages?.[0], '1');
    assert.equal(made[0].pages?.[0], '21');
  });

  it('ein kurzer Text wird ein gewöhnlicher Post', async () => {
    let calls = 0;
    await createInParts(['kurz'], async (_, series) => {
      calls++;
      assert.equal(series, undefined);
      return 'x';
    });
    assert.equal(calls, 1);
  });
});
