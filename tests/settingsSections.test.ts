import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Abstände auf Einstellungsseiten (Daria, 2026-12-02: „konsistent und robust“): Jede Seite mit Abschnittsüberschriften
 * (`FieldGroup heading`) stellt sie in den einen Rahmen `SettingsSections` (40 zwischen Abschnitten, Vorbild
 * „Funktionen“; `FeatureSwitches` bringt ihn mit). So erfindet keine Seite eigene Abstände. Bauteile wie ShowcaseFunctions stehen in einem solchen
 * Rahmen der Seite und zählen hier nicht.
 */
const ROUTES = 'src/app';

/** Listen der Routine stehen in deren eigener Dichte (`g.block`), es sind keine Einstellungsseiten */
const ROUTINE_LISTS = new Set(['routine/neustart.tsx', 'routine/papierkorb.tsx']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.tsx') ? [path] : [];
  });
}

describe('Einstellungsseiten: ein Rahmen für Abschnitte', () => {
  it('Jede Seite mit Abschnittsüberschriften nutzt SettingsSections', () => {
    const missing = files(ROUTES)
      .filter((path) => !ROUTINE_LISTS.has(path.slice(ROUTES.length + 1)))
      .filter((path) => {
        const source = readFileSync(path, 'utf8');
        return /<FieldGroup\b[^>]*\bheading\b/.test(source) && !/<(SettingsSections|FeatureSwitches)>/.test(source);
      });
    assert.deepEqual(missing, []);
  });
});
