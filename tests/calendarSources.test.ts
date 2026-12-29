import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { onlyShown } from '../packages/daten/data/calendarSources';
import type { Reminder } from '../packages/daten/data/reminders';

const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r }) as Reminder;
const list = [
  rem({ id: 't', want: 'Zahnarzt', onDate: '2026-12-29', atTime: '12:30' }),
  rem({ id: 'a', want: 'Milch' }),
  rem({ id: 'h', want: 'Yoga', perWeek: 3 }),
];

describe('Deine Kalender (Blatt F)', () => {
  it('ohne Ausgeschaltetes bleibt alles', () => {
    const data = { list, saved: [1] };
    assert.equal(onlyShown(data, new Set()), data);
  });
  it('Termine aus: Aufgaben und Habits bleiben', () => {
    assert.deepEqual(
      onlyShown({ list, saved: [] }, new Set(['termine'])).list.map((r) => r.id),
      ['a', 'h'],
    );
  });
  it('Aufgaben aus: nur Termine; Gemerkt aus: nichts Gemerktes', () => {
    const out = onlyShown({ list, saved: [1] }, new Set(['aufgaben', 'gemerkt']));
    assert.deepEqual(
      out.list.map((r) => r.id),
      ['t'],
    );
    assert.equal(out.saved.length, 0);
  });
});
