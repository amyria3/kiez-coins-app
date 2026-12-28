import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Breite am Desktop im Kalender (Prüfung 2026-12-29): Der Kalender hat keinen Rahmen mit Seitenleiste wie KiezCoins
 * (`DesktopFrame`), der die Breite vorgibt. Ohne Angabe lief jede Unterseite über das ganze Fenster: Feld 1392 breit,
 * Knöpfe links, Erklärung am rechten Rand. Jede Seite mit `SubScreen` nennt deshalb ihre Spalte (`column`), so breit
 * wie dieselbe Seite in KiezCoins: Ablauf 368 (Anmelden), Einstellungen 420 (Dein Konto), Inhalt 620 (Formular).
 */
const ROUTES = 'apps/kalender/app';

/** Öffnende Tags `<SubScreen …>`; `>` in Pfeilfunktionen und JSX innerhalb von `{…}` zählt nicht als Ende */
function openingTags(source: string, name: string): string[] {
  const tags: string[] = [];
  let at = source.indexOf(`<${name}`);
  while (at >= 0) {
    let depth = 0;
    let end = at;
    for (let i = at + name.length + 1; i < source.length; i++) {
      const c = source[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) {
        end = i;
        break;
      }
    }
    tags.push(source.slice(at, end + 1));
    at = source.indexOf(`<${name}`, end);
  }
  return tags.filter((tag) => /^<\w+[\s>]/.test(tag) && !tag.startsWith(`<${name}Props`));
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.tsx') ? [path] : [];
  });
}

describe('Kalender am Desktop', () => {
  for (const path of files(ROUTES)) {
    const source = readFileSync(path, 'utf8');
    const screens = openingTags(source, 'SubScreen');
    if (!screens.length) continue;
    it(`${path} nennt die Spalte jeder Unterseite`, () => {
      for (const tag of screens) assert.match(tag, /\bcolumn=\{/, `${path}: <SubScreen> ohne column={…}`);
    });
  }
});
