import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import type { Reminder } from '../packages/daten/data/reminders';
import { katerTone } from '../src/data/katerTone';

// Freitag, 20.11.2026, 10 Uhr: nur noch drei Tage in der Woche
const NOW = new Date(2026, 10, 20, 10, 0);
const r = (patch: Partial<Reminder>): Reminder => ({ id: 'a', want: 'a', doneThisWeek: 0, doneToday: false, ...patch }) as Reminder;

describe('Laut des Katers zur Erinnerung', () => {
  it('Ärger: Pflichttermin heute, noch offen', () => {
    assert.equal(katerTone(r({ onDate: '2026-11-20', atTime: '18:00' }), NOW), 'aerger');
  });
  it('Erinnerung: Termin optional, erledigt oder nicht heute', () => {
    assert.equal(katerTone(r({ onDate: '2026-11-20', required: false }), NOW), 'erinnerung');
    assert.equal(katerTone(r({ onDate: '2026-11-20', doneThisWeek: 1 }), NOW), 'erinnerung');
    assert.equal(katerTone(r({ onDate: '2026-11-21' }), NOW), 'erinnerung');
  });
  it('Ärger: Wochenroutine ohne Strich, und es wird knapp', () => {
    assert.equal(katerTone(r({ perWeek: 3 }), NOW), 'aerger');
  });
  it('Erinnerung: mit Strich, am Lieblingstag oder ausgesetzt', () => {
    assert.equal(katerTone(r({ perWeek: 3, doneThisWeek: 1 }), NOW), 'erinnerung');
    assert.equal(katerTone(r({ perWeek: 3, preferredDay: 5 }), NOW), 'erinnerung');
    assert.equal(katerTone(r({ perWeek: 3, skippedToday: true }), NOW), 'erinnerung');
  });
  it('Erinnerung: feste Wochentage', () => {
    assert.equal(katerTone(r({ weekdays: [5] }), NOW), 'erinnerung');
  });
});
