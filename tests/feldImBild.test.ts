import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Das aktive Eingabefeld ist immer zu sehen, auch bei offener Tastatur (UX_UI_Regeln, Daria 2026-11-15). Auf iPhone und
 * Android holt `revealFocused` (Nudge.tsx) das Feld nur in einer angemeldeten Scrollfläche ins Bild: SubScreen,
 * HeroScreen, ComposeSheet oder `FieldScrollView`. Eine nackte `ScrollView` mit einem Feld darin bleibt stehen, das
 * Feld liegt dann unter der Tastatur (Daria, 2026-12-29, Gespräch mit dem Kater).
 *
 * Geprüft wird je Datei: Steht darin eine nackte `<ScrollView` und ein Eingabefeld, muss die Datei hier mit Grund
 * stehen. Dazu: Mehrzeilige Felder wachsen mit dem Text (Maria Arkadieff, 2026-12-23), `numberOfLines` würde sie kappen.
 */
const ROOTS = ['src', 'packages/ui', 'apps/kalender'];
const INPUT = /<(TextInput|TextField|TagTextField|SearchField|KaterComposer)\b/;

/** Dateien mit nackter ScrollView und Feld, bei denen das Feld nicht in dieser ScrollView liegt */
const ALLOWED: Record<string, string> = {
  'src/components/TextSheets.tsx': 'waagerechter Blätter-Pager im ComposeSheet, dessen Fläche angemeldet ist',
  'src/components/ShareDialog.tsx': 'Suchfeld steht über der Freundesliste, nicht in ihr',
  'src/app/tour.tsx': 'waagerechter Seiten-Pager; das Feld der Rückmeldung liegt in einer FieldScrollView',
  'src/app/feed/[...ort].tsx': 'Suchfeld steht über der Liste, nicht in ihr',
  'packages/ui/components/Nudge.tsx': 'baut FieldScrollView selbst',
  'packages/ui/components/SubScreen.tsx': 'meldet seine ScrollView selbst an (NudgeScrollProvider)',
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules') return [];
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

const all = ROOTS.flatMap((r) => files(r));

describe('Aktives Feld bleibt über der Tastatur', () => {
  it('Felder in Scrollflächen stehen in einer angemeldeten Fläche', () => {
    const open = all.filter((f) => {
      const s = readFileSync(f, 'utf8');
      return /^\s*<ScrollView\b/m.test(s) && INPUT.test(s) && !ALLOWED[f];
    });
    assert.deepEqual(open, [], `Nackte ScrollView mit Eingabefeld: FieldScrollView nehmen oder hier mit Grund eintragen`);
  });

  it('Mehrzeilige Felder werden nicht auf Zeilen gekappt', () => {
    const capped = all.filter((f) => {
      const s = readFileSync(f, 'utf8');
      return [...s.matchAll(/<TextInput\b[\s\S]*?\/>/g)].some((m) => /\bmultiline\b/.test(m[0]) && /numberOfLines=/.test(m[0]));
    });
    assert.deepEqual(capped, [], 'multiline mit numberOfLines: Das Feld wächst nicht mit dem Text (useGrowingInput nehmen)');
  });
});
