import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Die Grenze der Mitglieder steht in der App (`MAX_MEMBERS`) und in der Datenbank (`group_max_members()`). Gelesen
 * als Text, damit der Test ohne Supabase-Client läuft. Pfade gelten vom Wurzelordner aus (node scripts/test.mjs).
 */
describe('Grenze der Mitglieder je Gruppe', () => {
  it('App und Datenbank nennen dieselbe Zahl', () => {
    const app = readFileSync('src/data/groups.ts', 'utf8').match(/export const MAX_MEMBERS = (\d+);/);
    const dir = 'supabase/migrations';
    const latest = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => readFileSync(join(dir, f), 'utf8').match(/function public\.group_max_members\(\)[\s\S]*?select (\d+);/))
      .filter(Boolean)
      .pop();
    assert.ok(app && latest);
    assert.equal(Number(app[1]), Number(latest[1]));
  });
});
