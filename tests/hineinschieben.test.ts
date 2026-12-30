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

/**
 * Ziehen aus „Ohne Uhrzeit“ (Maria, 2026-12-30, zum dritten Mal an einem Tag als kaputt gemeldet): Dieser Weg muss nach
 * jeder Änderung an Tag, DayList und Greifen halten.
 */
describe('Aufgaben ohne Uhrzeit lassen sich immer greifen', () => {
  const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r });
  const times = { start: '08:00', end: '21:00' };
  const list = [
    rem({ id: 'klavier', want: 'Klavier 1h', perWeek: 5 }),
    rem({ id: 'haendler', want: 'Händlerstatus setzen' }),
  ];
  const shown = { list, events: [], times };
  it('kurz vor Feierabend, ohne jeden Vorschlag im Tag: unter „Ohne Uhrzeit“ und `unplanned`, auch mit Vorschlag für später', () => {
    const now = new Date(2026, 11, 30, 20, 45);
    const view = dayRows('2026-12-30', now, { ...shown, plan: { on: true } });
    laterSuggestions(view.rows, now, shown, times);
    for (const id of ['klavier', 'haendler']) {
      const r = view.rows.find((x) => x.id === id);
      assert.equal(r?.unplanned, true, id);
    }
    // Habits bekommen keinen Vorschlag für später, Aufgaben schon
    assert.ok(view.rows.find((x) => x.id === 'haendler')?.later);
  });
  it('hat Platz gemacht oder heute nicht: bleibt greifbar', () => {
    const now = new Date(2026, 11, 30, 10, 0);
    const view = dayRows('2026-12-30', now, { ...shown, plan: { on: true, skip: new Set(['reminder:haendler', 'haendler']) } });
    const r = view.rows.find((x) => x.id === 'haendler');
    assert.ok(r?.unplanned || r?.suggestion, 'Händlerstatus');
  });
  it('nach Feierabend: Eingeschobenes bleibt zu seiner Uhrzeit', () => {
    const now = new Date(2026, 11, 30, 21, 10);
    const key = dayRows('2026-12-30', now, shown).rows.find((x) => x.id === 'haendler')?.key as string;
    const view = dayRows('2026-12-30', now, { ...shown, plan: { on: true, placed: { [key]: '21:45' } } });
    const r = view.rows.find((x) => x.id === 'haendler');
    assert.equal(r?.time, '21:45');
    assert.equal(r?.inserted, true);
    assert.ok(view.rows.indexOf(r!) >= (view.nowAt ?? 0));
  });
  it('nach Feierabend: vorbei Eingeschobenes steht nach Uhrzeit zwischen dem, was schon war (Simulator 30.12., 21:40)', () => {
    const lesen = rem({ id: 'lesen', want: 'Lesen', perWeek: 7, atTime: '21:30' });
    const all = { ...shown, list: [...list, lesen] };
    const now = new Date(2026, 11, 30, 21, 40);
    const key = dayRows('2026-12-30', now, all).rows.find((x) => x.id === 'haendler')?.key as string;
    const view = dayRows('2026-12-30', now, { ...all, plan: { on: true, placed: { [key]: '21:22' } } });
    const at = (id: string) => view.rows.findIndex((x) => x.id === id);
    assert.ok(at('haendler') >= 0 && at('lesen') >= 0);
    assert.ok(at('haendler') < at('lesen'), 'Händlerstatus 21:22 vor Lesen 21:30');
    assert.ok(at('lesen') < (view.nowAt ?? 0), 'beide vor der Linie');
  });
  it('eingeschoben und dann erledigt: bleibt zu seiner Uhrzeit, in Liste und Raster gleich (Simulator 30.12., 23:25)', () => {
    const now = new Date(2026, 11, 30, 23, 30);
    const key = dayRows('2026-12-30', now, shown).rows.find((x) => x.id === 'klavier')?.key as string;
    const done = { ...shown, list: shown.list.map((r) => (r.id === 'klavier' ? { ...r, doneToday: true, doneThisWeek: 1 } : r)) };
    const view = dayRows('2026-12-30', now, { ...done, plan: { on: true, placed: { [key]: '23:25' } } });
    const r = view.rows.find((x) => x.id === 'klavier');
    assert.equal(r?.time, '23:25');
    assert.equal(r?.done, true);
  });
  const index = readFileSync('apps/kalender/app/index.tsx', 'utf8');
  const dayList = readFileSync('apps/kalender/components/DayList.tsx', 'utf8');
  it('Greifen erlaubt: Vorschlag, Eingeschobenes, ohne Uhrzeit, nach Feierabend Wartendes', () => {
    assert.match(index, /can: \(row\) => row\.source === 'reminder' && !row\.done && !row\.past && \(!!row\.suggestion \|\| !!d\.suggest\.placed\[row\.key\] \|\| !!row\.unplanned \|\| \(\(!row\.time \|\| !!row\.deadline\) && /);
    assert.match(index, /place=\{offset === 0 && data \? placeOf\(data\) : undefined\}/);
  });
  it('DayList gibt jeder greifbaren Zeile ihren Weg zum Ziehen', () => {
    assert.match(dayList, /const trackOf = \(row: DayRow\): DragTrack \| undefined => \{\s*if \(!place\?\.can\(row\)\) return undefined;/);
    assert.match(dayList, /b\.node\(b\.row \? trackOf\(b\.row\) : undefined/);
  });
});

describe('Platz gemacht, nach Feierabend gleich wie davor (Simulator 30.12., 21:02)', () => {
  const dayList = readFileSync('apps/kalender/components/DayList.tsx', 'utf8');
  it('„Hat Platz gemacht für …“ und „Rückgängig“ hängen nicht an „Ohne Uhrzeit“', () => {
    assert.match(dayList, /if \(yieldedBy\) return t\('Hat Platz gemacht für „\{name\}“'/);
    assert.match(dayList, /\{yielded \? \(\s*<View style=\{styles\.trail\}>\s*<Pill label="Rückgängig"/);
  });
});

describe('Halten: gewandert ohne Ziehen öffnet kein Menü', () => {
  const lift = readFileSync('packages/ui/lib/liftDrag.ts', 'utf8');
  it('still() legt nur ab, wenn der Finger weiter als ein Tippen gewandert ist', () => {
    assert.match(lift, /if \(e && movedTooFar\(state\.current\.from, pointOf\(e\)\)\) return;\s*now\.current\.track\?\.still\?\.\(\);/);
  });
});

describe('Bedienung nach Zeigegerät, Layout nach Breite (Maria Arkadieff, 2026-12-30)', () => {
  const src = readFileSync('apps/kalender/app/index.tsx', 'utf8');
  it('Tag, Stapel und Habits bekommen die Desktop-Bedienung auch mit Maus im schmalen Fenster', () => {
    assert.match(src, /const pointer = desktop \|\| mouse;/);
    assert.equal((src.match(/desktop=\{pointer\}/g) ?? []).length, 3);
  });
  it('useMouse fragt die Maus ab, nicht die Breite', () => {
    const m = readFileSync('packages/ui/lib/mouse.ts', 'utf8');
    assert.match(m, /\(hover: hover\) and \(pointer: fine\)/);
  });
});
