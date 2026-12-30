import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Abhaken als Knöpfe in Tag, Stapel und Habits (Maria Arkadieff, 2026-12-30, Fassung 2): Unter dem Zeichen klappt ein
 * Kasten mit „Heute geschafft“ und dem nächsten Schritt aus dem ••• auf, „ohne den 3D Effekt, gern animiert“, Rahmen so
 * stark wie die Linien der Knöpfe. Bleibt nur eine Handlung, hakt das Zeichen mit einem Klick ab (Koordinator,
 * 2026-12-30). Erledigt: grün mit Haken (Fassung 1: „gut“). Der Kasten liegt über den folgenden Zeilen.
 */
const read = (p: string) => readFileSync(`apps/kalender/components/${p}.tsx`, 'utf8');
const pop = read('TickPop');
const day = read('DayList');
const style = (src: string, name: string) => src.match(new RegExp(`\\n    ${name}: \\{([^}]*)\\}`))?.[1] ?? '';

describe('Abhaken als Knöpfe', () => {
  it('Rahmen so stark wie die Linien der Knöpfe, ohne Schatten', () => {
    assert.match(pop, /<HandOutline line=\{pillLine\(\)\} width=\{fields\.line\}/);
    assert.doesNotMatch(style(pop, 'popBox') + style(pop, 'pop'), /shadow|elevation/);
  });
  it('schiebt nichts: Überlagerung, Platz der Zeile liegt oben', () => {
    assert.match(style(pop, 'pop'), /position: 'absolute', top: '100%'/);
    assert.match(pop, /export const LIFTED = \{ zIndex: 3 \}/);
  });
  it('nur Handlungen aus dem Menü; eine Handlung allein braucht keinen Kasten', () => {
    assert.match(pop, /const other = done \? undefined : menu\.find\(\(m\) => m\.id === second\)/);
    assert.match(pop, /const can = !!onTick && !!scope && !!other/);
    assert.match(day, /second: row\.suggestion \? 'notToday' : row\.sign === 'habit' \? 'pauseDay' : 'tomorrow'/);
    assert.match(read('StackList'), /useTickPop\(\{ id: r\.id, done: r\.doneToday, onTick: termin \? undefined : \(\) => onTick\(r\), menu, second: 'tomorrow' \}\)/);
    assert.match(read('HabitViews'), /useTickPop\(\{ id: r\.id, done: r\.doneToday, onTick: paused \? undefined : \(\) => onTick\(r\), menu, second: 'pauseDay' \}\)/);
  });
  it('alle drei Listen haben den Kasten und heben die offene Zeile', () => {
    for (const name of ['DayList', 'StackList', 'HabitViews']) {
      const src = read(name);
      assert.match(src, /<TickPopScope/, name);
      assert.match(src, /\{tick\.node\}/, name);
      assert.match(src, /LIFTED/, name);
    }
  });
  it('animiert, ohne Bewegung bei „Bewegung reduzieren“', () => {
    assert.match(pop, /if \(reduce\) \{\s*fade\.setValue/);
    assert.match(pop, /Animated\.timing\(fade/);
  });
  it('Maus, Finger und Tastatur öffnen', () => {
    assert.match(pop, /onHoverIn: mouse \?/);
    assert.match(pop, /mouse \|\| !can \? onTick\?\.\(\) : open \? hide\(\) : show\(\)/);
    assert.match(pop, /:focus-visible/);
    assert.match(pop, /e\.key !== 'Escape'/);
  });
  it('erledigt: grün 16 mit Haken, rund oder eckig', () => {
    assert.match(pop, /export const DONE = 16;/);
    assert.match(style(day, 'done'), /backgroundColor: palette\.green/);
    assert.match(style(day, 'doneSquare'), /borderRadius: 3/);
  });
});
