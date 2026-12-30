import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { daysFrom, gridOf } from '../packages/daten/data/gridDays';
import type { Reminder } from '../packages/daten/data/reminders';
import type { CalendarEvent } from '../packages/daten/data/calendar';

// Montag, 2026-12-28, 10:40 Ortszeit (Blatt F, 3 Tage)
const NOW = new Date(2026, 11, 28, 10, 40);
const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r });
const ev = (e: Partial<CalendarEvent> & { id: string; title: string; start: string }): CalendarEvent => ({ allDay: false, calendar: 'Termine', ...e }) as CalendarEvent;
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();

const list = [
  rem({ id: 'blut', want: 'Blutabnahme', onDate: '2026-12-28', atTime: '09:30', untilTime: '10:15' }),
  rem({ id: 'zahn', want: 'Zahnarzt', onDate: '2026-12-28', atTime: '12:30', untilTime: '13:30' }),
  rem({ id: 'milch', want: 'Milch kaufen' }),
  rem({ id: 'steuer', want: 'Steuer abgeben', onDate: '2026-12-28', untilTime: '18:00' }),
  rem({ id: 'kunde', want: 'Kundengespräch', onDate: '2026-12-29', atTime: '10:00' }),
];
const events = [ev({ id: 'chor', title: 'Chorprobe', start: at(28, 16), end: at(28, 17, 30) }), ev({ id: 'jonas', title: 'Jonas', start: at(28, 16, 30) })];

describe('Raster für 3 Tage (Blatt F, 2026-12-28)', () => {
  const grid = gridOf(daysFrom('2026-12-28', 3), NOW, { list, events });
  const [mo, di, mi] = grid.days;
  it('drei Tage ab heute, über den Monatswechsel', () => {
    assert.deepEqual(daysFrom('2026-12-30', 3), ['2026-12-30', '2026-12-31', '2027-01-01']);
    assert.deepEqual(grid.days.map((d) => d.day), ['2026-12-28', '2026-12-29', '2026-12-30']);
  });
  it('Kästen mit Anfang und Ende, ohne Ende eine Stunde', () => {
    const zahn = mo.items.find((i) => i.row.id === 'zahn')!;
    assert.deepEqual([zahn.start, zahn.end], [12 * 60 + 30, 13 * 60 + 30]);
    const kunde = di.items.find((i) => i.row.id === 'kunde')!;
    assert.deepEqual([kunde.start, kunde.end], [600, 660]);
  });
  it('Frist als Linie, nicht als Kasten', () => {
    assert.deepEqual(mo.deadlines.map((d) => [d.row.id, d.at]), [['steuer', 18 * 60]]);
    assert.equal(mo.items.some((i) => i.row.id === 'steuer'), false);
  });
  it('Frist allein geht über die ganze Spalte', () => {
    assert.deepEqual(mo.deadlines.map((d) => [d.lane, d.lanes]), [[0, 1]]);
  });
  it('Frist und Termin zur selben Zeit stehen nebeneinander, die Frist links (Daria, 2026-12-29)', () => {
    const klavier = rem({ id: 'klavier', want: 'Klavier üben', onDate: '2026-12-28', atTime: '18:00' });
    const [day] = gridOf(['2026-12-28'], NOW, { list: [...list, klavier], events }).days;
    assert.deepEqual(day.deadlines.map((d) => [d.row.id, d.lane, d.lanes]), [['steuer', 0, 2]]);
    const k = day.items.find((i) => i.row.id === 'klavier')!;
    assert.deepEqual([k.lane, k.lanes], [1, 2]);
  });
  it('ohne Uhrzeit heute in die erste freie halbe Stunde nach jetzt, eingeschoben', () => {
    const milch = mo.items.find((i) => i.row.id === 'milch')!;
    assert.equal(milch.start, 10 * 60 + 45);
    assert.equal(milch.row.inserted, true);
  });
  it('Überschneidung nebeneinander', () => {
    const chor = mo.items.find((i) => i.row.id === 'chor')!;
    const jonas = mo.items.find((i) => i.row.id === 'jonas')!;
    assert.deepEqual([chor.lane, jonas.lane, chor.lanes, jonas.lanes], [0, 1, 2, 2]);
    assert.equal(mo.items.find((i) => i.row.id === 'zahn')!.lanes, 1);
  });
  it('leerer Tag schrumpft, Linie nur heute, Raster 8 bis 20', () => {
    assert.equal(mi.empty, true);
    assert.equal(di.empty, false);
    assert.deepEqual(grid.nowAt, { day: '2026-12-28', minute: 640 });
    assert.deepEqual([grid.firstHour, grid.lastHour], [8, 20]);
    assert.equal(gridOf(daysFrom('2026-12-29', 3), NOW, { list, events }).nowAt, null);
  });
});

describe('Eingeschobenes neben einer Frist (Prüfung 2026-12-29)', () => {
  it('unter der Linie einer Frist wird nichts eingeschoben', () => {
    const many = Array.from({ length: 12 }, (_, i) => rem({ id: `t${i}`, want: `Aufgabe ${i}` }));
    const late = new Date(2026, 11, 28, 16, 50);
    const grid = gridOf(['2026-12-28'], late, { list: [rem({ id: 'steuer', want: 'Steuer abgeben', onDate: '2026-12-28', untilTime: '18:00' }), ...many], events: [] });
    const [mo] = grid.days;
    for (const i of mo.items) assert.ok(i.end <= 18 * 60 || i.start >= 18 * 60 + 30, `${i.row.id} ${i.start}`);
  });
});

describe('Vorschläge im Raster wie Blatt F (Maria, 2026-12-29)', () => {
  it('höchstens drei Vorschläge je Tag, je eine Stunde, der Rest wird gezählt', () => {
    const many = Array.from({ length: 12 }, (_, i) => rem({ id: `t${i}`, want: `Aufgabe ${i}` }));
    const grid = gridOf(['2026-12-28'], new Date(2026, 11, 28, 10, 40), { list: many, events: [] });
    const [mo] = grid.days;
    const suggested = mo.items.filter((i) => i.row.inserted);
    assert.equal(suggested.length, 3);
    for (const i of suggested) assert.equal(i.end - i.start, 60);
    assert.equal(mo.more, 9);
  });
});

describe('Dauer und Tageszeit im Raster (Blatt I, Maria 2026-12-29)', () => {
  it('ein Vorschlag ist so lang wie die längere geschätzte Dauer', () => {
    const grid = gridOf(['2026-12-28'], new Date(2026, 11, 28, 8, 0), { list: [rem({ id: 'sp', want: 'Spazieren', durationMin: 30, durationMax: 90 })], events: [] });
    const [i] = grid.days[0].items;
    assert.equal(i.end - i.start, 90);
  });
  it('abends passend: landet ab 17 Uhr, nicht früh am Tag', () => {
    const grid = gridOf(['2026-12-28'], new Date(2026, 11, 28, 8, 0), { list: [rem({ id: 'yo', want: 'Yoga', durationMin: 30, daytimes: ['evening'] })], events: [] });
    const [i] = grid.days[0].items;
    assert.equal(i.start, 17 * 60);
  });
});

describe('Andere haben keine Zeit (Blatt F)', () => {
  it('Flächen je Tag aus freigegebenen Kalendern, Tag ist nicht leer', () => {
    const busy = [{ groupId: 'g', userId: 't', name: 'Tom', day: '2026-12-29', starts: '09:00', ends: '14:00' }];
    const grid = gridOf(['2026-12-28', '2026-12-29'], new Date(2026, 11, 28, 8, 0), { list: [], events: [], busy });
    assert.deepEqual(grid.days[1].busy, [{ name: 'Tom', title: undefined, start: 9 * 60, end: 14 * 60 }]);
    assert.equal(grid.days[1].empty, false);
    assert.equal(grid.days[0].busy.length, 0);
  });
});

describe('Raster mit passenden Zeiten (Blatt I, 2026-12-29)', () => {
  const base = { on: true } as const;
  it('heute derselbe Vorschlag wie im Tag, gestrichelt, so lang wie geschätzt', () => {
    const grid = gridOf(daysFrom('2026-12-28', 3), NOW, { list, events }, base);
    const milch = grid.days[0].items.find((i) => i.row.id === 'milch')!;
    assert.equal(milch.row.inserted, true);
    assert.deepEqual([milch.start, milch.end], [10 * 60 + 45, 11 * 60 + 15]);
  });
  it('eingeschoben steht wie ein Eintrag, nicht gestrichelt', () => {
    const grid = gridOf(daysFrom('2026-12-28', 1), NOW, { list, events }, { ...base, placed: { 'r:milch': '14:00' } });
    const milch = grid.days[0].items.find((i) => i.row.id === 'milch')!;
    assert.equal(milch.row.inserted, undefined);
    assert.equal(milch.start, 14 * 60);
  });
  it('„Heute nicht“: kein Kasten, zählt unter „ohne Uhrzeit“', () => {
    const grid = gridOf(daysFrom('2026-12-28', 1), NOW, { list, events }, { ...base, skip: new Set(['r:milch']) });
    assert.equal(grid.days[0].items.some((i) => i.row.id === 'milch'), false);
    assert.equal(grid.days[0].more, 1);
  });
});

describe('Vorschläge im Raster: lange Überfälliges zuletzt (Maria Arkadieff, 2026-12-29)', () => {
  it('was heute offen ist, bekommt den früheren Platz, seit Tagen Überfälliges einen späteren', () => {
    const now = new Date(2026, 11, 29, 9, 0);
    const day = gridOf(['2026-12-29'], now, {
      list: [rem({ id: 'web', want: 'Simons Webseite', onDate: '2026-12-24' }), rem({ id: 'milch', want: 'Milch kaufen' })],
      events: [],
    }).days[0];
    const start = (id: string) => day.items.find((i) => i.row.id === id)?.start ?? -1;
    assert.ok(start('milch') >= 0 && start('web') > start('milch'));
  });
});

describe('Jetzt-Linie im Raster', () => {
  it('reicht abends bis zur laufenden Stunde, morgens ab ihr', () => {
    const late = gridOf(daysFrom('2026-12-28', 3), new Date(2026, 11, 28, 22, 40), { list: [], events: [] });
    assert.deepEqual([late.firstHour, late.lastHour], [8, 23]);
    const early = gridOf(daysFrom('2026-12-28', 3), new Date(2026, 11, 28, 6, 5), { list: [], events: [] });
    assert.deepEqual([early.firstHour, early.lastHour], [6, 20]);
    const other = gridOf(daysFrom('2026-12-29', 3), new Date(2026, 11, 28, 22, 40), { list: [], events: [] });
    assert.deepEqual([other.firstHour, other.lastHour], [8, 20]);
  });
});
