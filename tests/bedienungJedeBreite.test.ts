import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Jede Kalender-Funktion auf jeder Breite (Maria Arkadieff, 2026-12-30: „Das Layout von sehr schmal in Web und iPhone
 * ist dasselbe - doch die Funktionalität nicht.“, Regel: Die Breite bestimmt nur das Layout, Maus oder Finger, wie man
 * die Funktionen erreicht). Im Browser durchgegangen bei 1280 px mit Maus, 500 px mit Maus und iPhone-Größe mit Touch:
 * Tag, 3 und 7 Tage, Stapel, Habits, dazu Tastatur. Diese Prüfung hält die Wege fest.
 */
const read = (p: string) => readFileSync(p, 'utf8');
const index = read('apps/kalender/app/index.tsx');
const grid = read('apps/kalender/components/TimeGrid.tsx');

describe('Maus statt Breite entscheidet über die Bedienung', () => {
  it('Tag, Stapel und Habits: Stift, ••• und Darüberfahren mit Maus auf jeder Breite', () => {
    assert.match(index, /const pointer = desktop \|\| mouse;/);
    assert.match(index, /<DayList [^\n]*desktop=\{pointer\}/);
    assert.match(index, /<StackList [^\n]*desktop=\{pointer\}/);
    assert.match(index, /<HabitList [^\n]*desktop=\{pointer\}/);
  });
  it('Raster: Ziehen mit Maus sofort, mit dem Finger nach Halten, auch in der App (Koordinator, 2026-12-30)', () => {
    assert.match(grid, /const drag = onMove \? \{ dayAt, onMove, lift: setLifted, byHold: !\(Platform\.OS === 'web' && \(wide \|\| mouse\)\) \}/);
    assert.doesNotMatch(grid, /wide && !compact && onMove/);
    // Ohne Halten rollt ein Zug das Raster; angehoben steht die Seite still, Loslassen ohne Ziehen öffnet das Menü
    assert.match(grid, /drag\.byHold \? held\.current\.lifted : Math\.hypot/);
    assert.match(grid, /held\.current\.timer = setTimeout\(raise, LIFT_MS\)/);
    assert.match(grid, /lock\(true\)/);
    assert.match(grid, /settle\(\);\n\s+openMenu\?\.\(\);/);
  });
  it('Raster: jeder Kasten hat das Menü der Zeile (Halten, ••• mit Maus, Tastatur)', () => {
    assert.match(index, /<TimeGrid [^\n]*menuOf=\{menuOf\}/);
    assert.match(grid, /<ManageButton/);
    assert.match(grid, /accessibilityLabel=\{t\('Mehr zu diesem Eintrag'\)\}/);
    assert.match(grid, /accessibilityActions=\{openMenu \? \[\{ name: 'menu'/);
  });
});

describe('Halten öffnet das Menü auch im Handy-Browser', () => {
  for (const file of ['DayList', 'StackList', 'HabitViews', 'TimeGrid']) {
    it(file, () => {
      const src = read(`apps/kalender/components/${file}.tsx`);
      assert.match(src, /useHoldMenu\(/);
      assert.match(src, /hold\.onPressOut/);
      assert.doesNotMatch(src, /onLongPress=\{openMenu\}/);
    });
  }
  it('im Browser erst beim Loslassen, in der App beim Halten', () => {
    const src = read('packages/ui/lib/holdMenu.ts');
    assert.match(src, /if \(Platform\.OS !== 'web'\) return \{ onLongPress: open, onPressOut: undefined \};/);
    assert.match(src, /held\.current = false;\n\s+open\(\);/);
  });
});

describe('Menüs bleiben ganz sichtbar', () => {
  it('ein Menü an einem schmalen Knopf weit links rückt nach rechts statt aus dem Bild', () => {
    const src = read('packages/ui/components/FloatingMenu.tsx');
    assert.match(src, /const minLeft = Math\.max\(area\.x, insets\.left\) \+ space\[8\];/);
    assert.match(src, /\{ top: p\.top, right, maxHeight/);
  });
});

describe('Menü schließen fängt kein Tippen ab (iPhone-Simulator 2026-12-30)', () => {
  it('am iPhone eine Ebene über allem statt Modal, beim Ausblenden durchlässig', () => {
    const src = read('packages/ui/components/ActionMenu.tsx');
    assert.match(src, /<MenuLayer open=\{!!anchor\} onClose=\{close\}>/);
    assert.match(src, /<FullWindowOverlay /);
    assert.match(src, /pointerEvents=\{open \? 'auto' : 'none'\}/);
    assert.match(src, /toValue: open \? 1 : 0/);
    assert.match(src, /onPressIn=\{IOS \? onClose : undefined\}/);
  });
});

describe('Habits im Raster wie in der Tagesliste (Koordinator 2026-12-30)', () => {
  it('heute greifbar, nur für heute eingeschoben, nie an einen anderen Tag', () => {
    assert.match(index, /todayOnly=\{data \? \(row: DayRow\) => \(row\.sign === 'habit' \|\| row\.sign === 'habitDone'\) && placeOf\(data\)\.can\(row\)/);
    assert.match(index, /if \(row\.sign === 'habit' \|\| row\.sign === 'habitDone'\) return;/);
    assert.match(grid, /d\.day === today && todayOnly\?\.\(item\.row\)\n\s+\? \{ \.\.\.drag, oneDay: true, from: todayFrom \}/);
    assert.match(grid, /dx: drag\.oneDay \? 0 : g\.dx/);
    assert.match(grid, /day: drag\.oneDay \? day : drag\.dayAt\(day, g\.dx\)/);
  });
  it('nicht in die Vergangenheit, wie in der Tagesliste (Place.from)', () => {
    assert.match(index, /todayFrom=\{data \? Math\.ceil\(placeOf\(data\)\.from \/ 5\) \* 5 : undefined\}/);
    assert.match(grid, /\? \{ \.\.\.drag, oneDay: true, from: todayFrom \}/);
    assert.match(grid, /\(drag\?\.from \?\? 0\) - item\.start\)/);
  });
  it('halb breit am Handy: Titel statt Uhrzeit auch im niedrigen Kasten', () => {
    assert.match(grid, /\{narrow \|\| \(phone && item\.lanes > 1\) \? null : <Text/);
  });
  it('gezogen liegt der Kasten auch im Rahmen des Menüs über den anderen', () => {
    assert.match(grid, /up && styles\.upFrame/);
  });
});
