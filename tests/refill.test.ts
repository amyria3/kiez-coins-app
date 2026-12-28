import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { copy, refillEntries, refillInPlace } from '@kiezcoins/ui/theme/refill';

describe('Tokens beim Wechsel des Looks neu füllen', () => {
  it('füllt an Ort und Stelle, auch verschachtelt, und behält gehaltene Teile', () => {
    const color = { text: { primary: '#000', secondary: '#333' }, bg: '#FFF' };
    const heldText = color.text;
    refillInPlace(color, copy({ text: { primary: '#FFF', secondary: '#CCC' }, bg: '#111' }));
    assert.equal(color.bg, '#111');
    assert.equal(color.text, heldText);
    assert.equal(heldText.primary, '#FFF');
  });
  it('entfernt Schlüssel, die der neue Look nicht hat, und setzt neue', () => {
    const tag: Record<string, unknown> = { box: { borderRadius: 999, padding: 4 }, blur: true };
    refillInPlace(tag, copy({ box: { padding: 4 }, blur: false, ink: '#000' }));
    assert.deepEqual(tag, { box: { padding: 4 }, blur: false, ink: '#000' });
  });
  it('verändert die Grundwerte eines Looks nie', () => {
    const kiez = { routine: { task: '#ECCF55' }, cover: ['#1', '#2'] };
    const value = copy(kiez);
    refillInPlace(value, copy({ routine: { task: '#000' }, cover: ['#3'] }));
    assert.equal(kiez.routine.task, '#ECCF55');
    assert.deepEqual(kiez.cover, ['#1', '#2']);
    assert.deepEqual(value.cover, ['#3']);
  });
  it('Stile wie text.body werden neue Objekte, sonst überspringt React Native sie beim Vergleich', () => {
    const text: Record<string, unknown> = { body: { fontFamily: 'SpaceGrotesk' }, tag: { fontFamily: 'A' } };
    const before = text.body;
    refillEntries(text, copy({ body: { fontFamily: 'Karla' } }));
    assert.notEqual(text.body, before);
    assert.deepEqual(text, { body: { fontFamily: 'Karla' } });
  });
});

/** Alle Dateien unter `dir` mit der Endung */
function filesIn(dir: string, ending: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path, ending) : path.endsWith(ending) ? [path] : [];
  });
}

describe('Look wechselt ohne Neustart', () => {
  const src = join(process.cwd(), 'src');
  it('jede Seite zeichnet beim Wechsel neu (useLook)', () => {
    const missing = filesIn(join(src, 'app'), '.tsx').filter((f) => {
      const code = readFileSync(f, 'utf8');
      return /export default function/.test(code) && !/useLook\(\)/.test(code);
    });
    assert.deepEqual(missing, [], 'Seiten ohne useLook(): Sie behielten nach einem Wechsel des Looks die alten Farben');
  });
  it('Stylesheets auf oberster Ebene folgen dem Look (themed)', () => {
    const plain = [...filesIn(src, '.tsx'), ...filesIn(src, '.ts')].filter((f) =>
      /^(export )?const \w+ = StyleSheet\.create\(/m.test(readFileSync(f, 'utf8')),
    );
    assert.deepEqual(plain, [], 'StyleSheet.create auf oberster Ebene: in themed(() => StyleSheet.create({ … })) setzen');
  });
});
