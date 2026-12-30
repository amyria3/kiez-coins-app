import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { endPadding, fitsWithoutEnd, freeEnd } from '@kiezcoins/ui/lib/scrollEnd';

// Regel „Nicht rollen, wenn nur Abstand käme“ (Maria, 2026-12-29), design/UX_UI_Regeln.md in der Doku
describe('Nicht rollen, wenn nur Abstand käme', () => {
  it('liest den Abstand am Ende in Rollrichtung', () => {
    assert.equal(endPadding({ paddingBottom: 32, paddingHorizontal: 24 }), 32);
    assert.equal(endPadding({ paddingVertical: 16 }), 16);
    assert.equal(endPadding({ padding: 8 }), 8);
    assert.equal(endPadding({ paddingBottom: 0, padding: 8 }), 0);
    assert.equal(endPadding({ paddingRight: 12, paddingBottom: 40 }, true), 12);
    assert.equal(endPadding({ paddingBottom: '10%' }), 0);
    assert.equal(endPadding(undefined), 0);
  });
  it('rollt nicht, wenn der Inhalt ohne Abstand passt', () => {
    // Seitenleiste: 600 hoch, Inhalt 620 samt 32 Abstand unten → darunter wäre nur Abstand
    assert.equal(fitsWithoutEnd(600, 620, 32), true);
    assert.equal(fitsWithoutEnd(600, 600, 0), true);
  });
  it('rollt wie bisher, wenn darunter noch Inhalt kommt', () => {
    assert.equal(fitsWithoutEnd(600, 700, 32), false);
    assert.equal(fitsWithoutEnd(600, 633, 32), false);
  });
  it('Abstand unter einem schwebenden Knopf zählt wie Inhalt', () => {
    // Tagesliste am iPhone 17e: 700 hoch, Abstand unten 180, davon 180 unter „Neuer Termin“. Inhalt 620 ohne Abstand
    // passt in die Fläche, läge aber zum Teil unter dem Knopf → muss rollen (2026-12-30)
    assert.equal(freeEnd(180, 180), 0);
    assert.equal(fitsWithoutEnd(700, 800, freeEnd(180, 180)), false);
    assert.equal(fitsWithoutEnd(700, 690, freeEnd(180, 180)), true);
    assert.equal(freeEnd(32, 0), 32);
    assert.equal(freeEnd(32, 50), 0);
  });
  it('sperrt nichts, bevor gemessen ist', () => {
    assert.equal(fitsWithoutEnd(0, 620, 32), false);
    assert.equal(fitsWithoutEnd(600, 0, 32), false);
  });
  it('alle Seiten nehmen die ScrollView aus @kiezcoins/ui, nicht die aus react-native', () => {
    const root = process.cwd();
    const own = /import (type )?\{[^}]*\bScrollView\b[^}]*\} from ['"]react-native['"]/;
    const bad: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name.startsWith('.')) continue;
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name) && !p.endsWith(join('ui', 'components', 'Scroll.tsx')) && own.test(readFileSync(p, 'utf8'))) bad.push(p);
      }
    };
    for (const d of ['src', 'packages', 'apps']) walk(join(root, d));
    assert.deepEqual(bad, []);
  });
});
