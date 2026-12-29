import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { dayRows } from '../packages/daten/data/dayRows';
import { daysFrom, gridOf } from '../packages/daten/data/gridDays';
import { localDate } from '../packages/daten/data/reminderDates';
import type { Reminder } from '../packages/daten/data/reminders';
import type { CalendarEvent } from '../packages/daten/data/calendar';

/**
 * Zeitumstellung und Jahreswechsel im Kalender (Prüfung 2026-12-29). Die Tests laufen in Europe/Berlin
 * (scripts/test.mjs). Sommerzeit 2027: 28.03., 2:00 → 3:00; Winterzeit: 31.10., 3:00 → 2:00.
 */
const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r });
const ev = (e: Partial<CalendarEvent> & { id: string; title: string; start: string }): CalendarEvent => ({ allDay: false, calendar: 'Termine', ...e }) as CalendarEvent;

describe('Tage über Zeitumstellung und Jahreswechsel', () => {
  it('Sommerzeit: kein Tag fehlt, keiner doppelt', () => {
    assert.deepEqual(daysFrom('2027-03-27', 3), ['2027-03-27', '2027-03-28', '2027-03-29']);
  });
  it('Winterzeit: kein Tag doppelt (der 31.10. hat 25 Stunden)', () => {
    assert.deepEqual(daysFrom('2027-10-30', 3), ['2027-10-30', '2027-10-31', '2027-11-01']);
  });
  it('Woche über Silvester', () => {
    assert.deepEqual(daysFrom('2026-12-29', 7), ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
  });
  it('Mitternacht an Silvester gehört zum neuen Jahr', () => {
    assert.equal(localDate(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
    assert.equal(localDate(new Date(2027, 0, 1, 0, 0)), '2027-01-01');
  });
});

describe('Einträge an Tagen mit Zeitumstellung', () => {
  it('fester Wochentag um 9:00 steht am Umstellungstag um 9:00', () => {
    // 28.03.2027 ist ein Sonntag (ISO 7)
    const list = [rem({ id: 'yoga', want: 'Yoga', weekdays: [7], atTime: '09:00' })];
    const { rows } = dayRows('2027-03-28', new Date(2027, 2, 28, 7, 0), { list, events: [] });
    assert.deepEqual(rows.map((r) => [r.id, r.time]), [['yoga', '09:00']]);
  });
  it('Termin aus dem verbundenen Kalender bleibt auf seiner Ortszeit', () => {
    // 10:00 Sommerzeit = 08:00 UTC, 10:00 Winterzeit = 09:00 UTC
    const events = [ev({ id: 'som', title: 'Sommer', start: '2027-03-28T08:00:00Z' }), ev({ id: 'win', title: 'Winter', start: '2027-10-31T09:00:00Z' })];
    const som = dayRows('2027-03-28', new Date(2027, 2, 28, 7, 0), { list: [], events }).rows;
    const win = dayRows('2027-10-31', new Date(2027, 9, 31, 7, 0), { list: [], events }).rows;
    assert.deepEqual(som.map((r) => [r.id, r.time]), [['som', '10:00']]);
    assert.deepEqual(win.map((r) => [r.id, r.time]), [['win', '10:00']]);
  });
  it('Raster: Kasten am Umstellungstag an der Ortszeit', () => {
    const list = [rem({ id: 'arzt', want: 'Arzt', onDate: '2027-03-28', atTime: '10:30' })];
    const grid = gridOf(daysFrom('2027-03-27', 3), new Date(2027, 2, 27, 8, 0), { list, events: [] });
    const box = grid.days[1].items.find((i) => i.row.id === 'arzt')!;
    assert.deepEqual([box.start, box.end], [10 * 60 + 30, 11 * 60 + 30]);
  });
  it('Termin an Silvester und Neujahr im selben Raster', () => {
    const list = [rem({ id: 'feier', want: 'Feier', onDate: '2026-12-31', atTime: '20:00' }), rem({ id: 'lauf', want: 'Neujahrslauf', onDate: '2027-01-01', atTime: '11:00' })];
    const grid = gridOf(daysFrom('2026-12-30', 3), new Date(2026, 11, 30, 12, 0), { list, events: [] });
    assert.deepEqual(grid.days.map((d) => d.items.map((i) => i.row.id)), [[], ['feier'], ['lauf']]);
  });
});
