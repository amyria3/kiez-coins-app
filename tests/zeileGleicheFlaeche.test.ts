import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Eine Zeile in Tag, Stapel und Habits hat in jedem Zustand (Ruhe, Drüberfahren, offen, ausgewählt, angehoben) dieselbe
 * Breite, denselben Innenabstand und dieselben Spalten; nur die Farbe ändert sich (Maria Arkadieff, 2026-12-30: „Es gibt
 * keinen guten Grund, wieso der Check-Knopf on check springt“, Längen und Breiten ergeben sich aus dem Layout). Im Browser
 * gemessen: Kästchen 8 rechts der Zeilenkante in Ruhe, beim Drüberfahren, offen und ausgewählt.
 */
const read = (p: string) => readFileSync(p, 'utf8');
const files = ['DayList', 'StackList', 'HabitViews', 'Pick'].map((n) => [n, read(`apps/kalender/components/${n}.tsx`)] as const);
const style = (src: string, name: string) => src.match(new RegExp(`\\n    ${name}: \\{([^}]*)\\}`))?.[1] ?? '';

describe('Zeile: gleiche Fläche in jedem Zustand', () => {
  it('keine Zeile wird über den Rand gezogen', () => {
    for (const [name, src] of files) assert.doesNotMatch(src, /marginHorizontal: -/, name);
  });
  it('offen, ausgewählt und angehoben ändern nur Farbe und Schatten', () => {
    for (const [name, src] of files)
      for (const state of ['opened', 'selected'])
        if (style(src, state)) assert.doesNotMatch(style(src, state), /padding|margin|width/, `${name} ${state}`);
    const lifted = read('apps/kalender/components/DayList.tsx').match(/\n {4}lifted: \{([\s\S]*?)\n {4}\},/)?.[1] ?? '';
    assert.ok(lifted, 'lifted gefunden');
    assert.doesNotMatch(lifted, /padding|margin/);
  });
  it('alle Zeilen haben denselben Innenabstand', () => {
    for (const [name, src] of files.filter(([n]) => n !== 'Pick')) assert.match(style(src, 'row'), /paddingHorizontal: ROW_INSET/, name);
    assert.match(style(read('apps/kalender/components/Pick.tsx'), 'left'), /paddingHorizontal: ROW_INSET/);
  });
  it('das Kästchen steht als Spalte in der Zeile, nicht frei darüber', () => {
    const pick = read('apps/kalender/components/Pick.tsx');
    assert.doesNotMatch(style(pick, 'pick'), /position/);
    assert.doesNotMatch(pick, /pickSelected/);
  });
});
