import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * `themed()` (packages/ui/theme/tokens.ts) gibt einen Proxy zurück. Als ganzer Stil an ein Bauteil gegeben, frieren
 * Entwicklungs-Builds ihn ein, danach bricht jedes Lesen ab („trap result is configurable but target property is
 * non-configurable“) und die App stürzt beim ersten Textfeld ab (2026-12-30, `composerInput`). Stile also immer als
 * `themed(() => StyleSheet.create({ … }))` bauen und als `styles.x` lesen.
 *
 * Geprüft wird: Ein Wert aus `themed(() => ({ … }))` steht nirgends direkt in `style=`.
 */
const ROOTS = ['src', 'packages', 'apps'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name.startsWith('.')) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('themed() nur über StyleSheet als Stil', () => {
  it('kein themed()-Objekt direkt in style=', () => {
    const all = ROOTS.flatMap(files);
    const DEF = /(export\s+)?(?:const|let)\s+(\w+)\s*=\s*themed\(\(\)\s*=>\s*\(\{/g;
    const exported = new Set<string>();
    for (const file of all) for (const m of readFileSync(file, 'utf8').matchAll(DEF)) if (m[1]) exported.add(m[2]);
    const bad: string[] = [];
    for (const file of all) {
      const src = readFileSync(file, 'utf8');
      const names = new Set([...src.matchAll(DEF)].map((m) => m[2]));
      for (const name of exported) if (new RegExp(`import[^;]*\\b${name}\\b`).test(src)) names.add(name);
      for (const name of names) {
        // Als ganzer Wert in der Liste oder allein, nicht `name.x`, `name(…)` oder ein Vergleich
        if (new RegExp(`style=\\{\\[?(?:[^}]*[,\\[]\\s*)?${name}\\s*[,\\]}]`).test(src)) bad.push(`${file}: ${name}`);
      }
    }
    assert.deepEqual(bad, []);
  });
});
