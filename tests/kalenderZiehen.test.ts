import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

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
