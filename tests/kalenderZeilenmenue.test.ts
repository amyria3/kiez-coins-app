import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import type { DayRow } from '../packages/daten/data/dayRows';
import type { Reminder } from '../packages/daten/data/reminders';
import { rowMenu } from '../apps/kalender/lib/rowMenu';

/**
 * Menü an der Zeile im Kalender (2026-12-29, Prüfung: absagen und löschen ging nicht). Dieselben Listen wie an den
 * Karten in KiezCoins; geprüft wird, dass jede Art von Zeile beenden oder ausblenden kann und Fremdes geschützt bleibt.
 */
const now = new Date(2026, 11, 29, 10, 0);
const rem = (r: Partial<Reminder>): Reminder => ({ id: 'r1', want: 'zahnarzt', doneThisWeek: 0, doneToday: false, ...r });
const row = (r: Partial<DayRow>): DayRow => ({ key: 'r:r1', source: 'reminder', id: 'r1', title: 'zahnarzt', sign: 'termin', past: false, ...r });

describe('Menü an der Zeile', () => {
  it('Termin offen: absagen und endgültig löschen, kein Löschen', () => {
    const ids = rowMenu(row({}), { reminder: rem({ onDate: '2026-12-29', atTime: '09:30' }) }, now);
    assert.ok(ids.includes('cancel'));
    assert.ok(ids.includes('erase'));
    assert.ok(ids.includes('edit'));
    assert.ok(!ids.includes('delete'));
  });
  it('Termin erledigt: Haken zurücknehmen und löschen statt absagen', () => {
    const ids = rowMenu(row({ done: true }), { reminder: rem({ onDate: '2026-12-29', atTime: '09:30', doneToday: true }) }, now);
    assert.ok(ids.includes('undo'));
    assert.ok(ids.includes('delete'));
    assert.ok(!ids.includes('cancel'));
  });
  it('Aufgabe von heute: abbrechen, auf morgen, endgültig löschen', () => {
    const ids = rowMenu(row({ sign: 'aufgabe' }), { reminder: rem({ onDate: '2026-12-29' }) }, now);
    assert.ok(ids.includes('abort'));
    assert.ok(ids.includes('tomorrow'));
    assert.ok(ids.includes('erase'));
  });
  it('Habit: aufgeben ist erreichbar, sobald es heute geschafft ist', () => {
    const ids = rowMenu(row({ sign: 'habitDone', done: true }), { reminder: rem({ perWeek: 3, doneToday: true, doneThisWeek: 1 }) }, now);
    assert.ok(ids.includes('giveUp'));
    assert.ok(ids.includes('undo'));
  });
  it('Verbundener Kalender: nur ausblenden', () => {
    assert.deepEqual(rowMenu(row({ source: 'event', key: 'e:x', sign: 'linked' }), {}, now), ['hide']);
  });
  it('Gemeinsamer Eintrag: bearbeiten und löschen nur, wer eintragen darf', () => {
    const g = row({ source: 'group', key: 'g:r1' });
    assert.ok(!rowMenu(g, { canEditGroup: false }, now).includes('delete'));
    assert.ok(!rowMenu(g, { canEditGroup: false }, now).includes('edit'));
    assert.ok(rowMenu(g, { canEditGroup: true }, now).includes('delete'));
  });
  it('Eigene Zeile ohne geladene Erinnerung: kein Menü', () => {
    assert.deepEqual(rowMenu(row({}), {}, now), []);
  });
});

describe('Habit: dasselbe Menü in Tag und Habits', () => {
  it('der Tag nimmt für ein Habit das Menü der Ansicht Habits', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('apps/kalender/app/index.tsx', 'utf8');
    const entry = src.slice(src.indexOf('const menuOfEntry = '), src.indexOf('const ids = rowMenu(row,'));
    assert.match(entry, /if \(r && isHabit\(r\)\) return habitMenuOf\(r\);/);
    assert.match(src, /menuOf=\{habitMenuOf\}/);
  });
});
