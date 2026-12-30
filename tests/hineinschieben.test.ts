import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { dayRows } from '../packages/daten/data/dayRows';
import { dropTime, yieldingRows } from '../packages/daten/data/dropTime';
import { laterSuggestions } from '../packages/daten/data/laterSuggest';
import type { Reminder } from '../packages/daten/data/reminders';

/**
 * Hineinschieben in den vollen Abend (Maria Arkadieff, 2026-12-30, iPhone 20:29: zwei Einträge auf 20:45; „Ja, oder der
 * Abend wird optional verlängert“, „Eins von beidem“).
 */
const at = (h: number, m = 0) => h * 60 + m;
type R = { key: string; title: string; time?: string; endTime?: string; minutes?: number; suggestion?: { length: number } };
const placed = new Set(['klavier']);
const soft = (r: R) => !!r.suggestion || placed.has(r.key);

describe('Eingeschobenes weicht wie ein Vorschlag', () => {
  const klavier: R = { key: 'klavier', title: 'Klavier 1h', time: '20:45', endTime: '21:45' };
  const spazieren: R = { key: 'spazieren', title: 'Spazieren', time: '21:00', suggestion: { length: 30 } };
  const termin: R = { key: 'eltern', title: 'Elternabend', time: '20:30', endTime: '21:30' };
  it('auf der Zeit von Eingeschobenem: es weicht', () => {
    assert.deepEqual(yieldingRows([klavier], at(20, 45), 30, soft).map((r) => r.key), ['klavier']);
  });
  it('überschneidet sich mit mehreren: alle weichen zusammen, sonst bliebe eine Überlappung', () => {
    assert.deepEqual(yieldingRows([klavier, spazieren], at(20, 30), 60, soft).map((r) => r.key), ['klavier', 'spazieren']);
  });
  it('Termine und feste Uhrzeiten weichen nie', () => {
    assert.deepEqual(yieldingRows([termin], at(20, 45), 30, soft), []);
  });
  it('ohne Überschneidung weicht nichts', () => {
    assert.deepEqual(yieldingRows([klavier], at(21, 45), 30, soft), []);
  });
});

describe('Unter dem letzten Eintrag verlängert sich der Abend', () => {
  const row = (time: string, endTime?: string) => ({ time, endTime, title: time });
  it('beginnt, wenn der darüber endet, auch nach Feierabend', () => {
    const r = dropTime({ above: [row('20:45', '21:45')], below: [], length: 30, from: at(20, 29), end: at(21), fraction: 1 });
    assert.equal(r.start, at(21, 45));
  });
  it('höchstens bis Mitternacht: passt es nicht mehr, gibt es keinen freien Platz', () => {
    const r = dropTime({ above: [row('23:00', '23:50')], below: [], length: 30, from: at(20), end: at(21), fraction: 1 });
    assert.equal(r.freeUntil, undefined);
  });
});

describe('Heute Erledigtes wird heute nicht mehr vorgeschlagen', () => {
  const NOW = new Date(2026, 11, 30, 20, 25);
  const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r });
  const times = { start: '08:00', end: '21:00' };
  const list = [rem({ id: 'spazieren', want: 'Spazieren', perWeek: 6, doneThisWeek: 1, doneToday: true })];
  const shown = { list, events: [], times };
  const view = dayRows('2026-12-30', NOW, { ...shown, plan: { on: true } });
  laterSuggestions(view.rows, NOW, shown, times);
  const row = view.rows.find((r) => r.id === 'spazieren');
  it('kein Vorschlag, kein Vorschlag für später, abgehakt', () => {
    assert.equal(row?.suggestion, undefined);
    assert.equal(row?.later, undefined);
    assert.equal(row?.done, true);
  });
});

describe('So ist es im Kalender verdrahtet', () => {
  const src = readFileSync('apps/kalender/app/index.tsx', 'utf8');
  it('weich ist ein Vorschlag oder heute Eingeschobenes', () => {
    assert.match(src, /soft: \(row\) => !!row\.suggestion \|\| !!d\.suggest\.placed\[row\.key\]/);
  });
  it('Rückgängig stellt die alten Uhrzeiten wieder her', () => {
    assert.match(src, /placed: \{ \.\.\.Object\.fromEntries\(Object\.entries\(s\.placed\)\.filter\(\(\[k\]\) => !keys\.includes\(k\)\)\), \.\.\.before\.placed \}/);
  });
});
