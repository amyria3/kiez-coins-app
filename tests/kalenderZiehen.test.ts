import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { yieldingRow } from '../packages/daten/data/dropTime';
import { titleMinutes } from '../packages/daten/data/urgency';
import { dragTap } from '../packages/ui/lib/tapGuard';

/**
 * Ziehen im Kalender am Desktop (Maria, 2026-12-30: „Ich kann Sachen wieder nicht Drag & Drop verschieben“). Drei Wege
 * gibt es, jeder ist hier festgehalten, damit keiner bei einem Umbau still verschwindet:
 * - „1 Tag“: Vorschlag halten und ziehen (`track` an `useLiftDrag`, `place` an der Liste, nur heute),
 * - 3 und 7 Tage: Eintrag im Raster ziehen (`onMove`), danach öffnet er nicht,
 * - Stapel rechts neben dem Raster: Aufgabe hineinziehen (`onDrag`).
 */
const read = (p: string) => readFileSync(p, 'utf8');

describe('Nach dem Ziehen öffnet nichts', () => {
  it('Tippen ohne Ziehen öffnet', () => {
    const g = dragTap();
    g.down();
    assert.equal(g.tap(), true);
  });
  it('Das Klicken nach dem Ablegen zählt nicht, das nächste Tippen wieder', () => {
    const g = dragTap();
    g.down();
    g.drag();
    assert.equal(g.tap(), false);
    g.down();
    assert.equal(g.tap(), true);
  });
  it('Kam nach dem Ziehen kein Klicken, gilt das nächste Aufsetzen neu', () => {
    const g = dragTap();
    g.down();
    g.drag();
    g.down();
    assert.equal(g.tap(), true);
  });
});

describe('Die Wege zum Ziehen sind verdrahtet', () => {
  it('„1 Tag“: Vorschläge greifen und einschieben', () => {
    const list = read('apps/kalender/components/DayList.tsx');
    assert.match(list, /useLiftDrag\([\s\S]*?track: track &&/);
    const day = read('apps/kalender/app/index.tsx');
    assert.match(day, /<DayList[^\n]*place=\{offset === 0 && data \? placeOf\(data\) : undefined\}/);
    assert.match(day, /can: \(row\) => row\.source === 'reminder'[^\n]*row\.suggestion/);
  });
  it('Raster: Einträge verschieben, ohne danach das Formular zu öffnen', () => {
    const grid = read('apps/kalender/components/TimeGrid.tsx');
    assert.match(grid, /onPanResponderGrant: \(\) => \{\s*tapAfterDrag\.drag\(\);/);
    assert.match(grid, /onPress=\{opens \? \(\) => tapAfterDrag\.tap\(\) && onOpen\(row\)/);
    assert.match(read('apps/kalender/app/index.tsx'), /<TimeGrid[^\n]*onMove=\{move\}/);
  });
  it('Stapel neben dem Raster: Aufgaben hineinziehen', () => {
    assert.match(read('apps/kalender/app/index.tsx'), /<StackList[^\n]*onDrag=\{dragTask\}/);
  });
});

describe('Hineinschieben in den vollen Tag', () => {
  const rows = [
    { key: 'termin', time: '19:30' },
    { key: 'spazieren', time: '20:30', suggestion: { length: 30 } },
    { key: 'lesen', time: '21:30' },
  ];
  it('Der Vorschlag, auf dem die Aufgabe liegt, macht Platz', () => {
    assert.equal(yieldingRow(rows, 20 * 60, 60)?.key, 'spazieren');
  });
  it('Termine und Habits weichen nie', () => {
    assert.equal(yieldingRow(rows, 19 * 60 + 30, 30), undefined);
  });
  it('Ohne Überschneidung weicht nichts', () => {
    assert.equal(yieldingRow(rows, 20 * 60, 30), undefined);
    assert.equal(yieldingRow(rows, 21 * 60, 30), undefined);
  });
  it('Aufgaben ohne Uhrzeit lassen sich greifen', () => {
    assert.match(read('apps/kalender/app/index.tsx'), /can: \(row\) => [^\n]*!!row\.unplanned/);
  });
});

describe('Dauer aus dem Titel', () => {
  it('liest Stunden und Minuten', () => {
    assert.equal(titleMinutes('Klavier 1h'), 60);
    assert.equal(titleMinutes('Lesen 45 Min.'), 45);
    assert.equal(titleMinutes('Putzen 1,5 Std.'), 90);
    assert.equal(titleMinutes('15 min Joga jeden Tag'), 15);
    assert.equal(titleMinutes('Walk 2 hours'), 120);
  });
  it('liest keine Uhrzeiten, Mengen oder Unmögliches', () => {
    assert.equal(titleMinutes('Klavier üben'), null);
    assert.equal(titleMinutes('Um 14 Uhr anrufen'), null);
    assert.equal(titleMinutes('2 Hühner kaufen'), null);
    assert.equal(titleMinutes('iPhone 16h'), null);
    assert.equal(titleMinutes('Treffen 14:30'), null);
  });
});

describe('Abhaken am Vorschlag', () => {
  it('„Heute geschafft“ steht zuerst im Menü des Vorschlags', () => {
    assert.match(read('packages/ui/lib/actions.ts'), /SUGGESTION_MENU: ActionId\[\] = \['done',/);
  });
  it('Das Fragezeichen bleibt und hakt ab (mit der Maus per Klick, mit dem Finger über „Heute geschafft“)', () => {
    const list = read('apps/kalender/components/DayList.tsx');
    assert.match(list, /row\.suggestion && onTick \? \(\s*<Tap\s*\{\.\.\.tick\.sign\(desktop, setHoverSign\)\}/);
    assert.match(list, /<SuggestSign hot=\{hoverSign \|\| tick\.open\} \/>/);
  });
});
