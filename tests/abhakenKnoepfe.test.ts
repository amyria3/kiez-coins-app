import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Abhaken als Knöpfe in Tag, Stapel und Habits (Maria Arkadieff, 2026-12-30, Fassung 2): „Heute geschafft“ und der
 * nächste Schritt aus dem •••, animiert. Seit 2026-12-31 in der Zeile unter Titel und Zusatz, ohne Rahmen („wieso UNTER
 * der Linie? Es ist ja ein Item? Und es braucht kein Stroke UM die Buttons rum“). Bleibt nur eine Handlung, hakt das
 * Zeichen mit einem Klick ab (Koordinator, 2026-12-30). Erledigt: grün mit Haken (Fassung 1: „gut“).
 */
const read = (p: string) => readFileSync(`apps/kalender/components/${p}.tsx`, 'utf8');
const pop = read('TickPop');
const day = read('DayList');
const style = (src: string, name: string) => src.match(new RegExp(`\\n    ${name}: \\{([^}]*)\\}`))?.[1] ?? '';

describe('Abhaken als Knöpfe', () => {
  it('Knöpfe gehören zur Zeile: eigene Zeile ab der Kante des Zeichens, ohne Rahmen, die Zeile wächst', () => {
    assert.doesNotMatch(pop, /HandOutline|position: 'absolute'|zIndex/);
    assert.match(style(pop, 'grow'), /overflow: 'hidden'/);
    assert.match(pop, /outputRange: \[0, height\]/);
    assert.match(style(pop, 'line'), /flexBasis: '100%'/);
    assert.match(pop, /setIndent\(Math\.max\(0, e\.nativeEvent\.layout\.x - ROW_INSET\)\)/);
    for (const name of ['DayList', 'StackList', 'HabitViews']) {
      const src = read(name);
      assert.match(src, /tick\.row/, name);
      assert.match(src, /\{tick\.node\}\n {4}<\/(Animated\.)?View>/, name);
    }
  });
  it('Maus: erst nach kurzer Ruhe auf dem Zeichen, Verlassen schließt immer', () => {
    assert.match(pop, /const POP_DWELL = 300;/);
    assert.match(pop, /show\(openNow\.current \? 0 : POP_DWELL\)/);
    assert.match(pop, /onHoverOut: mouse \? \(\) => \(setHover\?\.\(false\), can && hide\(POP_GRACE\)\)/);
  });
  it('Finger: nur ein Tipp daneben schließt, Rollen nicht; offen rollt die Zeile ins Bild', () => {
    assert.match(pop, /Math\.hypot\([^)]*\) < TAP_SLOP\) setOpen\(null\)/);
    assert.match(pop, /reveal\?\.\(y \+ h\)/);
    assert.match(readFileSync('apps/kalender/app/index.tsx', 'utf8'), /<TickReveal\.Provider value=\{reveal\}>/);
  });
  it('nur Handlungen aus dem Menü; eine Handlung allein braucht keine Knöpfe', () => {
    assert.match(pop, /const other = done \? undefined : menu\.find\(\(m\) => m\.id === second\)/);
    assert.match(pop, /const can = !!onTick && !!scope && !!other/);
    assert.match(day, /second: row\.suggestion \? 'notToday' : row\.sign === 'habit' \? 'pauseDay' : 'tomorrow'/);
    assert.match(read('StackList'), /useTickPop\(\{ id: r\.id, done: r\.doneToday, onTick: termin \? undefined : \(\) => onTick\(r\), menu, second: 'tomorrow' \}\)/);
    assert.match(read('HabitViews'), /useTickPop\(\{ id: r\.id, done: r\.doneToday, onTick: paused \? undefined : \(\) => onTick\(r\), menu, second: 'pauseDay' \}\)/);
  });
  it('alle drei Listen haben die Knöpfe', () => {
    for (const name of ['DayList', 'StackList', 'HabitViews']) assert.match(read(name), /<TickPopScope/, name);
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
    // „bitte mit Stroke“ (2026-12-31): derselbe Umriss wie das offene Zeichen
    assert.match(style(day, 'done'), /borderWidth: HOT_LINE, borderColor: color\.text\.primary/);
    assert.match(style(pop, 'hot'), /borderWidth: HOT_LINE/);
    assert.match(style(day, 'doneSquare'), /borderRadius: 3/);
  });
});
