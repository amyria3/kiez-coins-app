import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textHeight, type MeasuredNode } from '../packages/ui/lib/textHeight';

/**
 * Nachbau eines Felds mit `fill` (flex: 1) in einer Spalte: Solange es wachsen darf, ist es mindestens so hoch wie die
 * Spalte und wie seine Mindesthöhe. Rand 1,5 auf doppelter Pixeldichte: offsetHeight − clientHeight = 3.
 */
function field({ text, column, border = 3 }: { text: number; column: number; border?: number }) {
  const style = { height: '', minHeight: '', flexGrow: '1', flexBasis: '0%' };
  const px = (v: string) => (v.endsWith('px') ? parseFloat(v) : 0);
  const outer = () => {
    const own = style.height ? px(style.height) : text + border;
    const grown = style.flexGrow === '0' ? own : Math.max(own, column);
    return Math.max(grown, px(style.minHeight));
  };
  const node: MeasuredNode = {
    style,
    get offsetHeight() { return outer(); },
    get clientHeight() { return outer() - border; },
    // Ist der Inhalt kleiner als das Feld, meldet der Browser die Höhe des Felds
    get scrollHeight() { return Math.max(text, outer() - border); },
  };
  return node;
}

test('Feld mit fill misst den Text, nicht die gestreckte Spalte', () => {
  assert.equal(textHeight(field({ text: 40, column: 300 })), 43);
});

test('Gemessene Höhe als Mindesthöhe wächst bei der nächsten Messung nicht weiter (doppelte Pixeldichte)', () => {
  const node = field({ text: 40, column: 300 });
  let h = 0;
  for (let i = 0; i < 20; i++) {
    node.style.minHeight = `${Math.max(88, h)}px`;
    h = textHeight(node);
  }
  assert.equal(h, 43);
});

test('Langer Text bekommt seine volle Höhe', () => {
  assert.equal(textHeight(field({ text: 500, column: 300 })), 503);
});

test('Messen stellt die Stile wieder her', () => {
  const node = field({ text: 40, column: 300 });
  node.style.minHeight = '88px';
  textHeight(node);
  assert.deepEqual(node.style, { height: '', minHeight: '88px', flexGrow: '1', flexBasis: '0%' });
});
