import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { dayRows } from '../packages/daten/data/dayRows';
import { laterSuggestions } from '../packages/daten/data/laterSuggest';
import type { Reminder } from '../packages/daten/data/reminders';

/**
 * Vorschlag für die nächsten freien Tage (Maria Arkadieff, 2026-12-30): Was heute bis zum Feierabend keinen Platz
 * mehr hat, bekommt den ersten freien Platz an einem der nächsten Tage, statt „kein Vorschlag“.
 */
// Mittwoch, 2026-12-30, 20:45: bis 21:00 passt nichts mehr
const NOW = new Date(2026, 11, 30, 20, 45);
const DAY = '2026-12-30';
const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r });
const times = { start: '08:00', end: '21:00' };
const plan = { on: true };

describe('Vorschlag für die nächsten freien Tage', () => {
  const list = [
    rem({ id: 'klavier', want: 'Klavier 1h' }),
    rem({ id: 'haendler', want: 'Händlerstatus setzen' }),
    rem({ id: 'yoga', want: 'Yoga', weekdays: [3], doneToday: false }),
    // Morgen früh belegt: Der erste freie Platz liegt danach
    rem({ id: 'arzt', want: 'Arzt', onDate: '2026-12-31', atTime: '08:00', untilTime: '09:30' }),
  ];
  const shown = { list, events: [], times };
  const view = dayRows(DAY, NOW, { ...shown, plan });
  laterSuggestions(view.rows, NOW, shown, times);
  const of = (id: string) => view.rows.find((r) => r.id === id);

  it('heute ohne Platz, morgen nach dem Termin, in der Reihenfolge der Zeilen', () => {
    assert.equal(of('klavier')?.unplanned, true);
    assert.deepEqual(of('klavier')?.later, { day: '2026-12-31', start: 9 * 60 + 30, length: 60 });
    assert.deepEqual(of('haendler')?.later, { day: '2026-12-31', start: 10 * 60 + 30, length: 30 });
  });
  it('Habits bekommen keinen Vorschlag für später', () => {
    assert.equal(of('yoga')?.later, undefined);
  });
  it('Zeilen mit Vorschlag für heute bleiben unberührt', () => {
    const early = new Date(2026, 11, 30, 10, 0);
    const v = dayRows(DAY, early, { ...shown, plan });
    laterSuggestions(v.rows, early, shown, times);
    assert.ok(v.rows.every((r) => !r.later));
  });
});

describe('Überschrift über Verschobenem (Maria, 2026-12-30)', () => {
  const src = readFileSync('apps/kalender/components/DayList.tsx', 'utf8');
  it('„Heute nicht erledigt / verschoben“, sobald unter „Ohne Uhrzeit“ etwas einen späteren Vorschlag hat', () => {
    assert.match(src, /section\.kind === 'untimed' && rows\.slice\(section\.at\)\.some\(\(r\) => r\.later\)\) return t\('Heute nicht erledigt \/ verschoben'\)/);
    assert.match(src, /<SectionHead label=\{sectionLabel\(section, rows\)\} \/>/);
  });
});
