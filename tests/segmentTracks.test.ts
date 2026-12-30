import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { fitSpacing, fullWidth, labelCap, restLayouts, spaceOf, trackWidths, tracksOf } from '../packages/ui/lib/segmentTracks';

const M = { pad: 8, tightPad: 4, extra: 8, tightExtra: 4, barPad: 4 };

describe('Umschalter: Spuren nach Bereich', () => {
  it('Privat bekommt vor den geteilten Modi eine eigene Spur', () => {
    assert.deepEqual(tracksOf([{ key: 'private' }, { key: 'groups' }, { key: 'nearby' }, { key: 'everywhere' }]), [[0], [1, 2, 3]]);
  });
  it('Einträge eines Bereichs teilen eine Spur, auch in „Me & Myself“', () => {
    assert.deepEqual(tracksOf([{ key: 'structure', space: 'me' }, { key: 'private', space: 'me' }]), [[0, 1]]);
    assert.deepEqual(tracksOf([{ key: 'active' }, { key: 'archive' }]), [[0, 1]]);
  });
  it('ein Eintrag vorn im Bereich „me“ trennt wie Privat', () => {
    assert.deepEqual(tracksOf([{ key: 'lead', space: 'me' }, { key: 'groups' }, { key: 'nearby' }]), [[0], [1, 2]]);
  });
  it('eigene Spur im selben Bereich (Kalender: 1 · 3 · 7 | Stapel · Habits · Stats)', () => {
    const tabs = [
      { key: '1', space: 'me' as const, track: 'tage' },
      { key: '3', space: 'me' as const, track: 'tage' },
      { key: '7', space: 'me' as const, track: 'tage' },
      { key: 'stapel', space: 'me' as const, track: 'themen' },
      { key: 'habits', space: 'me' as const, track: 'themen' },
    ];
    assert.deepEqual(tracksOf(tabs), [[0, 1, 2], [3, 4]]);
  });
  it('Privat gehört ohne Angabe zu Me & Myself', () => {
    assert.equal(spaceOf({ key: 'private' }), 'me');
    assert.equal(spaceOf({ key: 'kiez' }), 'shared');
  });
});

describe('Umschalter: Lage des Knopfs', () => {
  it('ein Eintrag allein füllt seine Spur bis auf den Rand', () => {
    assert.deepEqual(restLayouts([80], 80 + 2 * 16 + 2 * 4, 8, M), [{ x: 4, width: 112 }]);
  });
  it('der gewählte Reiter bekommt den Zuschlag, der Rest verteilt sich gleich', () => {
    const [a, b] = restLayouts([50, 50], 200, 8, M);
    // Innen 192: gewählt 50 + 2 × 8 + 2 × 8 = 82, daneben 66, freie 44 zu gleichen Teilen
    assert.deepEqual(a, { x: 4, width: 104 });
    // Ist der zweite gewählt, liegt er hinter dem schmaleren ersten: 4 + 66 + 22
    assert.deepEqual(b, { x: 92, width: 104 });
  });
});

describe('Umschalter: Kürzen', () => {
  it('ohne Wahl auf der Spur bleibt mehr Platz für die Beschriftungen', () => {
    // Innen 192, drei Reiter je 44 mit Polsterung 2 × 8: ohne Wahl passt alles, mit Wahl nicht
    assert.equal(labelCap([44, 44, 44], null, 200, 8, M), Infinity);
    assert.ok(labelCap([44, 44, 44], 0, 200, 8, M) < 44);
  });
});

describe('Umschalter: Raumregel', () => {
  // Gemessen im Feed auf Englisch: Me & Myself | Groups, Neighborhood, Everywhere
  const feed = [[76.2], [44.5, 89.6, 73]];
  // Ohne Kürzen braucht die Zeile Beschriftungen + Ränder + Spalt + 2 × pad je Eintrag + 2 × extra je Spur
  const need = (s: { pad: number; extra: number }) => 76.2 + 44.5 + 89.6 + 73 + 4 * 4 + 8 + 8 * s.pad + 4 * s.extra;

  it('reicht der Platz, bleiben Polsterung und Zuschlag voll', () => {
    assert.deepEqual(fitSpacing(feed, 500, 8, M), { pad: 8, extra: 8 });
  });
  it('fehlt wenig, schrumpft nur die Polsterung, und nur so weit wie nötig', () => {
    const s = fitSpacing(feed, 380, 8, M);
    assert.equal(s.extra, 8);
    assert.ok(s.pad > 4 && s.pad < 8);
    assert.ok(need(s) <= 380);
  });
  it('393 pt (iPhone 15): alles passt ohne Kürzen', () => {
    const s = fitSpacing(feed, 393 - 32, 8, M);
    assert.ok(need(s) <= 361);
  });
  it('nie unter die engen Maße, auch wenn danach gekürzt werden muss', () => {
    assert.deepEqual(fitSpacing(feed, 300, 8, M), { pad: 4, extra: 4 });
  });
});

describe('Umschalter: volle Breite ohne Kürzen', () => {
  it('ist genau die Breite, ab der fitSpacing nichts abgibt', () => {
    const feed = [[76.2], [44.5, 89.6, 73]];
    const w = fullWidth(feed, 8, M);
    assert.deepEqual(fitSpacing(feed, w, 8, M), { pad: 8, extra: 8 });
    assert.notDeepEqual(fitSpacing(feed, w - 2, 8, M), { pad: 8, extra: 8 });
  });
});

describe('Umschalter: Breite der Spuren im Kalender (fitTracks)', () => {
  const S = { pad: 8, extra: 8 };
  const K = { pad: 8, tightPad: 8, extra: 8, tightExtra: 8, barPad: 4 };
  // Gemessen 29.12.: 1 · 3 · 7 | Stapel · Habits · Stats | Feed
  const row = [[7, 9, 9], [42, 42, 35], [32]];
  it('„1 · 3 · 7“ und „Feed“ geben nie ab, auch wenn es eng wird (360 Punkte)', () => {
    const [tage, themen, feed] = trackWidths(row, 328, 8, S, K);
    assert.equal(tage, 7 + 9 + 9 + 6 * 8 + 8 + 16);
    assert.equal(feed, 32 + 16 + 8 + 16);
    assert.equal(tage + themen + feed + 16, 328);
  });
  it('bei 393 Punkten passen alle Wörter ganz', () => {
    const [, themen] = trackWidths(row, 361, 8, S, K);
    assert.ok(themen >= 42 + 42 + 35 + 6 * 8 + 8);
  });
  it('gewählt „Stapel“: Die Spur bekommt den Zuschlag von den Spuren ohne Wahl, wenn es sonst nicht passt (iPhone 17e)', () => {
    const themenFull = 42 + 42 + 35 + 6 * 8 + 8 + 16;
    // Ohne Wahl der Spur gerechnet reicht die Spur nicht für alle Wörter samt Zuschlag: „Ha… St…“
    const [, before] = trackWidths(row, 350, 8, S, K);
    assert.ok(before < themenFull);
    const [tage, themen, feed] = trackWidths(row, 350, 8, S, K, 1);
    assert.ok(themen >= themenFull);
    // „1 · 3 · 7“ gibt seinen Zuschlag ab und bekommt nur seinen Teil vom Rest, „Feed“ steht ohne Zuschlag
    assert.ok(tage < 7 + 9 + 9 + 6 * 8 + 8 + 16);
    assert.equal(feed, 32 + 16 + 8);
    assert.ok(tage + themen + feed + 16 <= 350.001);
  });
  it('passt es ohnehin, ändert die Wahl nichts an den Spuren', () => {
    assert.deepEqual(trackWidths(row, 500, 8, S, K, 1), trackWidths(row, 500, 8, S, K));
    assert.deepEqual(trackWidths(row, 350, 8, S, K, 0), trackWidths(row, 350, 8, S, K));
  });
  it('freier Platz geht nur an Spuren mit mehreren Reitern', () => {
    const [tage, themen, feed] = trackWidths(row, 500, 8, S, K);
    assert.equal(feed, 72);
    assert.ok(tage > 97 && themen > 175);
    assert.equal(Math.round(tage + themen + feed + 16), 500);
  });
});
