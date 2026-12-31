import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

// Maria Arkadieff, 2026-12-30: „Die Adresse links ist nicht synchron“. Das Formular daneben speicherte live, die
// Liste im Kalender lud aber erst beim Schließen neu und zeigte noch den zuerst getippten Ort. Gilt für jedes Feld.
const form = readFileSync('packages/routine/ReminderForm.tsx', 'utf8');
const aside = readFileSync('apps/kalender/components/EntryAside.tsx', 'utf8');

test('Formular meldet jedes gelungene Live-Speichern, auch beim Verlassen', () => {
  const result = form.slice(form.indexOf('saves.element('));
  assert.match(result.slice(0, 300), /onResult:\s*\(ok, \{ leaving \}\) => \{\s*if \(ok\) onChanged\?\.\(\);/);
});

test('Zelle im Kalender gibt die Meldung an die Liste weiter', () => {
  const reminder = aside.slice(aside.indexOf('<ReminderForm'));
  assert.match(reminder.slice(0, 600), /onChanged=\{onChanged\}/);
});
