import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { monthBar, monthDays, monthShare } from '../packages/daten/data/monthStats';
import type { Reminder } from '../packages/daten/data/reminders';

// Dienstag, 2026-12-29, 10:40
const NOW = new Date(2026, 11, 29, 10, 40);
const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, createdAt: '2026-11-01T00:00:00Z', ...r });
const set = (...d: string[]) => new Set(d);

describe('Stats · Monat in Zahlen (Blatt H)', () => {
  const dec = monthDays(NOW);
  it('alle Tage des Monats, auch der Vormonat', () => {
    assert.equal(dec.length, 31);
    assert.equal(dec[0], '2026-12-01');
    const nov = monthDays(NOW, -1);
    assert.deepEqual([nov[0], nov[nov.length - 1], nov.length], ['2026-11-01', '2026-11-30', 30]);
  });
  it('feste Tage: geplant im ganzen Monat, verpasst nur Vergangenes', () => {
    // Mo und Do im Dezember 2026: 9 Tage
    const yoga = rem({ id: 'y', want: 'Yoga', weekdays: [1, 4] });
    const data = { done: new Map([['y', set('2026-12-03', '2026-12-07', '2026-12-10')]]), skipped: new Map([['y', set('2026-12-14')]]) };
    // Bis 28.: 8 geplant, 3 geschafft, 1 Pause, 4 verpasst; 31. Do ist noch offen
    assert.deepEqual(monthBar(yoga, dec, data, NOW), { done: 3, missed: 4, pause: 1, of: 9 });
  });
  it('angelegt mitten im Monat: davor zählt nichts', () => {
    const r = rem({ id: 'k', want: 'Klavier', weekdays: [1, 2, 3, 4, 5, 6, 7], createdAt: '2026-12-25T08:00:00Z' });
    const bar = monthBar(r, dec, { done: new Map([['k', set('2026-12-25', '2026-12-26')]]), skipped: new Map() }, NOW);
    // 25.–31.: 7 geplant, 2 geschafft, 27. und 28. verpasst, 29. heute offen
    assert.deepEqual(bar, { done: 2, missed: 2, pause: 0, of: 7 });
  });
  it('x-mal pro Woche: verpasst, was in vergangenen Wochen fehlte', () => {
    const r = rem({ id: 'j', want: 'Joggen', perWeek: 3, createdAt: '2026-11-01T00:00:00Z' });
    // Woche 30.11.–6.12. (6 Tage im Dezember → Ziel 3): 2 geschafft → 1 verpasst
    // Woche 7.–13.12.: 3 geschafft; Woche 14.–20.: 1 geschafft + 1 Pause → 1 verpasst; 21.–27.: 0 → 3 verpasst
    const done = set('2026-12-01', '2026-12-03', '2026-12-08', '2026-12-09', '2026-12-11', '2026-12-15');
    const bar = monthBar(r, dec, { done: new Map([['j', done]]), skipped: new Map([['j', set('2026-12-16')]]) }, NOW);
    assert.deepEqual(bar, { done: 6, missed: 5, pause: 1, of: 13 });
  });
  it('Anteil geschafft: Pausen zählen nicht', () => {
    assert.equal(monthShare([{ done: 7, missed: 1, pause: 0, of: 8 }, { done: 3, missed: 2, pause: 1, of: 9 }]), 77);
    assert.equal(monthShare([]), null);
  });
});
