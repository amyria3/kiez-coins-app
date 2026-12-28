import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { pastDayEntries, type PastRow } from '../packages/daten/data/pastDay';

// Mi, 18.11.2026 (Zeitzone Europe/Berlin, siehe scripts/test.mjs)
const DAY = '2026-11-18';
const row = (id: string, more: Partial<PastRow> = {}): PastRow => ({
  id,
  want: id,
  weekdays: null,
  created_at: '2026-11-01T08:00:00Z',
  archived_at: null,
  ...more,
});
const states = (e: ReturnType<typeof pastDayEntries>) => e.map((x) => `${x.want}:${x.state}`);

describe('Rückblick auf einen vergangenen Tag (2026-11-29)', () => {
  it('fester Wochentag: geschafft mit Uhrzeit, sonst ausgefallen', () => {
    const rows = [row('joga', { weekdays: [3] }), row('klavier', { weekdays: [3, 5] }), row('laufen', { weekdays: [1] })];
    const e = pastDayEntries(DAY, rows, [{ reminder_id: 'joga', done_at: '2026-11-18T20:10:00Z' }], []);
    assert.deepEqual(states(e), ['joga:done', 'klavier:missed']);
    assert.equal(e[0].doneAt, '21:10');
    assert.equal(e[0].times, 1);
  });
  it('Erledigung kurz nach Mitternacht gehört zum nächsten Tag (Ortszeit)', () => {
    const e = pastDayEntries(DAY, [row('joga', { weekdays: [3] })], [{ reminder_id: 'joga', done_at: '2026-11-18T23:30:00Z' }], []);
    assert.deepEqual(states(e), ['joga:missed']);
  });
  it('ausgesetzt zählt nicht als ausgefallen', () => {
    const e = pastDayEntries(DAY, [row('joga', { weekdays: [3] })], [], [{ reminder_id: 'joga', day: DAY }]);
    assert.deepEqual(states(e), ['joga:skipped']);
  });
  it('erst ab dem Tag des Anlegens, nur bis zum Beenden', () => {
    const rows = [
      row('neu', { weekdays: [3], created_at: '2026-11-19T08:00:00Z' }),
      row('alt', { weekdays: [3], archived_at: '2026-11-16T10:00:00Z', ended_as: 'cancelled' }),
    ];
    assert.deepEqual(pastDayEntries(DAY, rows, [], []), []);
  });
  it('beendet an dem Tag: aufgegeben, abgebrochen, abgesagt', () => {
    const rows = [
      row('joga', { weekdays: [3], archived_at: '2026-11-18T12:00:00Z', ended_as: 'given_up' }),
      row('lesen', { weekdays: [3], archived_at: '2026-11-18T12:00:00Z', ended_as: 'cancelled' }),
      row('arzt', { on_date: '2026-11-20', at_time: '10:00:00', archived_at: '2026-11-18T12:00:00Z', ended_as: 'cancelled' }),
    ];
    const e = pastDayEntries(DAY, rows, [], []);
    assert.deepEqual(states(e), ['joga:givenUp', 'lesen:cancelled', 'arzt:calledOff']);
    // Der Arzttermin war für den 20. geplant: am 18. ohne Uhrzeit
    assert.equal(e[2].time, undefined);
  });
  it('gelöscht verschwindet, außer es wurde an dem Tag erledigt', () => {
    const rows = [
      row('weg', { weekdays: [3], archived_at: '2026-11-25T12:00:00Z', ended_as: 'deleted' }),
      row('geschafft', { weekdays: [3], archived_at: '2026-11-25T12:00:00Z', ended_as: 'deleted' }),
    ];
    const e = pastDayEntries(DAY, rows, [{ reminder_id: 'geschafft', done_at: '2026-11-18T09:00:00Z' }], []);
    assert.deepEqual(states(e), ['geschafft:done']);
  });
  it('einmalig: Termin offen, Aufgabe ausgefallen, vorgemerkt ausgelassen, an anderen Tagen nichts', () => {
    const rows = [
      row('matratze', { on_date: DAY, at_time: '13:00:00' }),
      row('konzert', { on_date: DAY, at_time: '20:00:00', required: false }),
      row('steuer', { on_date: DAY, until_time: '18:00:00' }),
      row('morgen', { on_date: '2026-11-19', at_time: '09:00:00' }),
    ];
    const e = pastDayEntries(DAY, rows, [], []);
    assert.deepEqual(states(e), ['matratze:open', 'steuer:missed', 'konzert:passed']);
    assert.equal(e[1].until, true);
  });
  it('Termin, der nicht geklappt hat: weder ausgefallen noch abgesagt', () => {
    const rows = [row('physio', { on_date: DAY, at_time: '10:00:00', archived_at: `${DAY}T11:00:00Z`, ended_as: 'not_attended' })];
    assert.deepEqual(states(pastDayEntries(DAY, rows, [], [])), ['physio:notAttended']);
  });
  it('vorher erledigt: ohne Uhrzeit des späteren Tags', () => {
    const e = pastDayEntries(DAY, [row('arzt', { on_date: '2026-11-20', at_time: '10:00:00' })], [{ reminder_id: 'arzt', done_at: '2026-11-18T09:00:00Z' }], []);
    assert.deepEqual(states(e), ['arzt:done']);
    assert.equal(e[0].time, undefined);
  });
  it('x-mal pro Woche steht nur da, wenn etwas passiert ist', () => {
    const rows = [row('tatum'), row('putzen')];
    const e = pastDayEntries(DAY, rows, [
      { reminder_id: 'tatum', done_at: '2026-11-18T09:00:00Z' },
      { reminder_id: 'tatum', done_at: '2026-11-18T17:00:00Z' },
    ], []);
    assert.deepEqual(states(e), ['tatum:done']);
    assert.equal(e[0].doneAt, '10:00');
    assert.equal(e[0].times, 2);
  });
  it('Reihenfolge: mit Uhrzeit nach Zeit, danach nach Zustand', () => {
    const rows = [
      row('b', { weekdays: [3] }),
      row('a', { weekdays: [3] }),
      row('spät', { weekdays: [3], at_time: '19:00:00' }),
      row('früh', { weekdays: [3], at_time: '08:00:00' }),
    ];
    const e = pastDayEntries(DAY, rows, [{ reminder_id: 'b', done_at: '2026-11-18T09:00:00Z' }], []);
    assert.deepEqual(states(e), ['früh:missed', 'spät:missed', 'b:done', 'a:missed']);
  });
});
