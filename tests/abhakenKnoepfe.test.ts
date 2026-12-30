import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Abhaken als Knöpfe im Tag (Maria Arkadieff, 2026-12-30, Fassung 2): Unter dem Zeichen klappt ein Kasten mit
 * „Heute geschafft“ und dem nächsten Schritt auf, „ohne den 3D Effekt, gern animiert“, Rahmen so stark wie die Linien der
 * Knöpfe. Erledigt: grün mit Haken (Fassung 1: „gut“). Der Kasten liegt über den folgenden Zeilen, statt sie zu schieben.
 */
const src = readFileSync('apps/kalender/components/DayList.tsx', 'utf8');
const style = (name: string) => src.match(new RegExp(`\\n    ${name}: \\{([^}]*)\\}`))?.[1] ?? '';
const hook = src.slice(src.indexOf('function useTickPop'), src.indexOf('const styles = themed'));

describe('Abhaken als Knöpfe', () => {
  it('Rahmen so stark wie die Linien der Knöpfe, ohne Schatten', () => {
    assert.match(hook, /<HandOutline line=\{pillLine\(\)\} width=\{fields\.line\}/);
    assert.doesNotMatch(style('popBox') + style('pop'), /shadow|elevation/);
  });
  it('schiebt nichts: Überlagerung, Platz der Zeile liegt oben', () => {
    assert.match(style('pop'), /position: 'absolute', top: '100%'/);
    assert.match(style('popSlot'), /zIndex: 3/);
  });
  it('zweiter Knopf je Art, aus dem Menü der Zeile', () => {
    assert.match(src, /row\.suggestion \? 'notToday' : row\.sign === 'habit' \? 'pauseDay' : 'tomorrow'/);
    assert.match(hook, /menu\.find\(\(m\) => m\.id === want\)/);
    assert.match(hook, /row\.done \? 'Haken zurücknehmen' : 'Heute geschafft'/);
  });
  it('animiert, ohne Bewegung bei „Bewegung reduzieren“', () => {
    assert.match(hook, /if \(reduce\) \{\s*fade\.setValue/);
    assert.match(hook, /Animated\.timing\(fade/);
  });
  it('Maus, Finger und Tastatur öffnen', () => {
    assert.match(hook, /onHoverIn: mouse \?/);
    assert.match(hook, /mouse \|\| !can \? onTick\?\.\(row\) : open \? hide\(\) : show\(\)/);
    assert.match(hook, /:focus-visible/);
    assert.match(hook, /e\.key !== 'Escape'/);
  });
  it('erledigt: grün 16 mit Haken, rund oder eckig', () => {
    assert.match(src, /const DONE = 16;/);
    assert.match(style('done'), /backgroundColor: palette\.green/);
    assert.match(style('doneSquare'), /borderRadius: 3/);
  });
});
