import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { formatTemplate } from '../packages/sprache/plural';
import ar from '../packages/sprache/i18n/ar.json';
import en from '../packages/sprache/i18n/en.json';
import fr from '../packages/sprache/i18n/fr.json';
import he from '../packages/sprache/i18n/he.json';
import ru from '../packages/sprache/i18n/ru.json';
import uk from '../packages/sprache/i18n/uk.json';

const TERMINE = '{n, plural, one {Heute steht bei Dir # Termin an, um {zeit}.} other {Heute stehen bei Dir # Termine an, der nächste um {zeit}.}}';

describe('Mehrzahlformen', () => {
  it('Platzhalter innerhalb eines Falls (Termin-Hinweis, 2026-11-30)', () => {
    assert.equal(formatTemplate(TERMINE, { n: 1, zeit: '13:00' }, 'de'), 'Heute steht bei Dir 1 Termin an, um 13:00.');
    assert.equal(formatTemplate(TERMINE, { n: 3, zeit: '13:00' }, 'de'), 'Heute stehen bei Dir 3 Termine an, der nächste um 13:00.');
  });
  it('Sprachregeln', () => {
    const t = '{n, plural, one {a} few {b} many {c} other {d}}';
    assert.deepEqual([1, 3, 5, 11, 21].map((n) => formatTemplate(t, { n }, 'ru')), ['a', 'b', 'c', 'c', 'a']);
    assert.equal(formatTemplate('{n, plural, one {# x} two {zwei} other {# y}}', { n: 2 }, 'he'), 'zwei');
  });
  it('keine Übersetzung bleibt als rohe Formel stehen', () => {
    const packs = { en, fr, uk, ru, ar, he } as const;
    for (const [l, dict] of Object.entries(packs)) {
      for (const [key, value] of Object.entries(dict as Record<string, string>)) {
        for (const text of [key, value]) {
          if (!text.includes(', plural,')) continue;
          const vars: Record<string, string | number> = {};
          for (const m of text.matchAll(/\{(\w+)(?:\}|, plural)/g)) vars[m[1]] = 'x';
          for (const m of text.matchAll(/\{(\w+), plural/g)) vars[m[1]] = 0;
          for (const n of [0, 1, 2, 3, 5, 11, 21]) {
            for (const m of text.matchAll(/\{(\w+), plural/g)) vars[m[1]] = n;
            const out = formatTemplate(text, vars, l as keyof typeof packs);
            assert.ok(!/[{}]|plural/.test(out), `${l}: ${text} (n=${n}) → ${out}`);
          }
        }
      }
    }
  });
});
