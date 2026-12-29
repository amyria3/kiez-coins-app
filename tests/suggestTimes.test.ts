import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { dayRows } from '../packages/daten/data/dayRows';
import type { Reminder } from '../packages/daten/data/reminders';
import { habitWindow, suggestTimes } from '../packages/daten/data/suggestTimes';

// Montag, 2026-12-28, 10:40 Ortszeit (Blatt I)
const NOW = new Date(2026, 11, 28, 10, 40);
const DAY = '2026-12-28';
const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r });
/** Haken an Werktagen der letzten Wochen um `hour`:`min` */
const ticks = (n: number, hour: number, min = 10) => {
  const out: string[] = [];
  for (let back = 1; out.length < n; back++) {
    const d = new Date(2026, 11, 28 - back, hour, min);
    if (d.getDay() !== 0 && d.getDay() !== 6) out.push(d.toISOString());
  }
  return out;
};

describe('Passende Zeit (Blatt I, 2026-12-28)', () => {
  it('Gewohnheit erst ab 8 Haken, Fenster mit den meisten', () => {
    assert.equal(habitWindow(ticks(7, 17), NOW, 21 * 60), null);
    const w = habitWindow([...ticks(9, 17), ...ticks(3, 9)], NOW, 21 * 60);
    assert.deepEqual(w && { from: w.from, to: w.to, hits: w.hits, of: w.of, weekend: w.weekend }, { from: 17 * 60, to: 19 * 60, hits: 9, of: 12, weekend: false });
  });
  it('Haken nach dem Feierabend zählen nicht (meist nachgetragen)', () => {
    assert.equal(habitWindow(ticks(10, 22), NOW, 21 * 60), null);
  });
  it('freie Lücke ab jetzt, zwei Vorschläge überlappen nicht', () => {
    const s = suggestTimes(
      [{ key: 'a', id: 'a', minutes: 15 }, { key: 'b', id: 'b', minutes: 60 }],
      { day: NOW, from: 10 * 60 + 40, end: 21 * 60, busy: [{ start: 11 * 60, end: 12 * 60, title: 'Zahnarzt' }] },
      NOW,
    );
    assert.equal(s.get('a')?.start, 10 * 60 + 45);
    assert.equal(s.get('a')?.freeUntil, 11 * 60);
    assert.deepEqual(s.get('a')?.between, { after: 'Zahnarzt' });
    assert.equal(s.get('b')?.start, 12 * 60);
  });
  it('Tageszeit vor der ersten Lücke, ohne Dauer eine halbe Stunde', () => {
    const s = suggestTimes([{ key: 'a', id: 'a', daytimes: ['evening'] }], { day: NOW, from: 10 * 60 + 40, end: 21 * 60, busy: [] }, NOW);
    assert.deepEqual([s.get('a')?.start, s.get('a')?.length, s.get('a')?.lengthGuessed, s.get('a')?.why.kind], [17 * 60, 30, true, 'daytime']);
  });
  it('passt nichts bis zum Feierabend: kein Vorschlag', () => {
    const s = suggestTimes([{ key: 'a', id: 'a', minutes: 120 }], { day: NOW, from: 20 * 60, end: 21 * 60, busy: [] }, NOW);
    assert.equal(s.has('a'), false);
  });
});

describe('Tag mit passenden Zeiten (Blatt I)', () => {
  const list = [
    rem({ id: 'zahn', want: 'Zahnarzt', onDate: DAY, atTime: '12:30', untilTime: '13:30' }),
    rem({ id: 'milch', want: 'Milch kaufen', durationMin: 15 }),
    rem({ id: 'klavier', want: 'Klavier üben', weekdays: [1, 2, 3, 4, 5, 6, 7], durationMin: 30 }),
    rem({ id: 'raetsel', want: 'Rätsel testen', durationMin: 600 }),
  ];
  const history = new Map([['klavier', [...ticks(9, 17), ...ticks(3, 9)]]]);
  it('Vorschläge stehen nach Uhrzeit, ohne Vorschlag unter „Ohne Uhrzeit“', () => {
    const v = dayRows(DAY, NOW, { list, events: [], plan: { on: true, history } });
    assert.deepEqual(v.rows.map((r) => [r.title, r.time ?? null, !!r.suggestion]), [
      ['Milch kaufen', '10:45', true],
      ['Zahnarzt', '12:30', false],
      ['Klavier üben', '17:00', true],
      ['Rätsel testen', null, false],
    ]);
    assert.equal(v.nowAt, 0);
    assert.deepEqual(v.section, { at: 3, kind: 'untimed' });
    assert.equal(v.rows[2].suggestion?.why.kind, 'habit');
  });
  it('eingeschoben: ein normaler Eintrag mit Ende, kein Vorschlag mehr', () => {
    const v = dayRows(DAY, NOW, { list, events: [], plan: { on: true, history, placed: { 'r:klavier': '17:00' } } });
    const k = v.rows.find((r) => r.id === 'klavier');
    assert.deepEqual([k?.time, k?.endTime, k?.inserted, !!k?.suggestion], ['17:00', '17:30', true, false]);
  });
  it('heute nicht und ausgeschaltet: ohne Vorschlag', () => {
    const v = dayRows(DAY, NOW, { list, events: [], plan: { on: true, history, skip: new Set(['r:milch']) } });
    assert.equal(v.rows.find((r) => r.id === 'milch')?.unplanned, true);
    const off = dayRows(DAY, NOW, { list, events: [], plan: { on: false } });
    assert.equal(off.rows.filter((r) => r.suggestion).length, 0);
  });
});
