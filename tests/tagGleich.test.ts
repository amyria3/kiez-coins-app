// Gleiche Daten, gleicher Tag in beiden Apps (Umzug in den Kalender, 2026-12-28): Der Kalender (dayRows) beachtet
// dieselben Zustände wie KiezCoins (`dueToday` in reminderDates). Aussetzen, „Auf morgen“, Wochenziel und Überfälliges
// kommen aus der Datenbank und gelten damit in beiden Apps. Was der Kalender anders zeigt, ist Absicht (Blatt F):
// Erledigtes bleibt grau stehen, statt zu verschwinden.
import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { dayRows } from '../packages/daten/data/dayRows';
import { dueToday } from '../packages/daten/data/reminderDates';
import type { Reminder } from '../packages/daten/data/reminders';

// Montag, 2026-12-28, 10:40 Ortszeit
const NOW = new Date(2026, 11, 28, 10, 40);
const DAY = '2026-12-28';
const rem = (r: Partial<Reminder> & { id: string }): Reminder => ({ want: r.id, doneThisWeek: 0, doneToday: false, ...r });

const list: Reminder[] = [
  rem({ id: 'laufen', perWeek: 3 }),
  rem({ id: 'laufen-morgen', perWeek: 3, postponedToday: true }),
  rem({ id: 'laufen-ausgesetzt', perWeek: 3, skippedToday: true, skippedThisWeek: 1 }),
  rem({ id: 'laufen-geschafft', perWeek: 2, doneThisWeek: 2 }),
  rem({ id: 'yoga-montag', weekdays: [1], atTime: '18:00' }),
  rem({ id: 'yoga-dienstag', weekdays: [2], atTime: '18:00' }),
  rem({ id: 'yoga-ausgesetzt', weekdays: [1], atTime: '19:00', skippedToday: true }),
  rem({ id: 'steuer-gestern', onDate: '2026-12-27', untilTime: '18:00', required: true }),
  rem({ id: 'brief-heute', onDate: DAY, untilTime: '17:00' }),
  rem({ id: 'brief-morgen', onDate: '2026-12-29', untilTime: '17:00' }),
];

describe('Tag in Kalender und KiezCoins', () => {
  const shown = new Set(dayRows(DAY, NOW, { list, events: [], me: 'me' }).rows.map((r) => r.id));
  it('offen heute: im Kalender genau das, was KiezCoins als fällig führt', () => {
    for (const r of list) assert.equal(shown.has(r.id), dueToday(r, NOW), r.id);
  });
  it('erledigt heute: KiezCoins nimmt es aus „fällig“, der Kalender zeigt es grau', () => {
    const done = [rem({ id: 'laufen-heute', perWeek: 3, doneThisWeek: 1, doneToday: true }), rem({ id: 'yoga-heute', weekdays: [1], atTime: '08:00', doneToday: true })];
    const rows = dayRows(DAY, NOW, { list: done, events: [], me: 'me' }).rows;
    for (const r of done) {
      assert.equal(dueToday(r, NOW), false, r.id);
      assert.equal(rows.find((x) => x.id === r.id)?.past, true, r.id);
    }
  });
  it('Überfälliges steht oben, ohne die Uhrzeit des alten Tages', () => {
    const rows = dayRows(DAY, NOW, { list, events: [], me: 'me' }).rows;
    assert.equal(rows[0].id, 'steuer-gestern');
    assert.equal(rows[0].overdue, true);
    assert.equal(rows[0].time, undefined);
  });
});
