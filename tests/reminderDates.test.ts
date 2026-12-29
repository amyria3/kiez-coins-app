import { strict as assert } from 'node:assert';
import { describe, it, test } from 'node:test';

import { addDays, canPostpone, canSkip, challengeDay, pausesLeft, dayState, outOfReachOf, capitalize, dueAt, dueToday, goalOf, isOverdue, plannedGoalOf, isoWeekday, kindOf, localDate, parseDate, parseUntil, routineLabel, weekStart } from '../packages/daten/data/reminderDates';
import type { Reminder } from '../packages/daten/data/reminders';
import { titleFit } from '../src/components/routine/constants';

// Mittwoch, 2026-11-18, 10:00 Ortszeit
const NOW = new Date(2026, 10, 18, 10, 0);
const reminder = (patch: Partial<Reminder>): Reminder => ({ id: 'r', want: 'joggen gehen', doneThisWeek: 0, doneToday: false, ...patch }) as Reminder;

describe('Datum', () => {
  it('localDate schreibt JJJJ-MM-TT in Ortszeit', () => assert.equal(localDate(NOW), '2026-11-18'));
  it('addDays geht über Monatsgrenzen', () => assert.equal(localDate(addDays(14, NOW)), '2026-12-02'));
  it('isoWeekday: Montag 1 bis Sonntag 7', () => {
    assert.equal(isoWeekday(NOW), 3);
    assert.equal(isoWeekday(new Date(2026, 10, 22)), 7);
  });
  it('weekStart ist Montag 0:00', () => {
    const d = weekStart(NOW);
    assert.equal(localDate(d), '2026-11-16');
    assert.equal(d.getHours(), 0);
  });
});

describe('Art und Ziel', () => {
  it('„um“ ist ein Termin, „bis“ eine Aufgabe, wiederkehrend ohne Art', () => {
    assert.equal(kindOf({ onDate: '2026-11-20', atTime: '9:00' }), 'termin');
    assert.equal(kindOf({ onDate: '2026-11-20', untilTime: '9:00' }), 'aufgabe');
    assert.equal(kindOf({ onDate: '2026-11-20', atTime: '9:00', untilTime: '10:00' }), 'aufgabe');
    assert.equal(kindOf({}), undefined);
  });
  it('Ziel: einmalig 1, sonst x-mal pro Woche oder Anzahl fester Tage', () => {
    assert.equal(goalOf({ onDate: '2026-11-20', perWeek: 3 }), 1);
    assert.equal(goalOf({ perWeek: 3 }), 3);
    assert.equal(goalOf({ weekdays: [1, 3, 5] }), 3);
    assert.equal(goalOf({}), 1);
  });
});

describe('Fälligkeit', () => {
  it('feste Tage: heute fällig, wenn heute einer ist', () => {
    assert.equal(dueToday(reminder({ weekdays: [3] }), NOW), true);
    assert.equal(dueToday(reminder({ weekdays: [1] }), NOW), false);
    assert.equal(dueToday(reminder({ weekdays: [3], doneToday: true }), NOW), false);
  });
  it('x-mal pro Woche: fällig, bis das Ziel erreicht ist', () => {
    assert.equal(dueToday(reminder({ perWeek: 2, doneThisWeek: 1 }), NOW), true);
    assert.equal(dueToday(reminder({ perWeek: 2, doneThisWeek: 2 }), NOW), false);
  });
  it('dueAt: einmalig zum „bis“, sonst zum „um“', () => {
    assert.equal(dueAt(reminder({ onDate: '2026-11-20', atTime: '9:00', untilTime: '11:30' }), NOW)?.getTime(), new Date(2026, 10, 20, 11, 30).getTime());
    assert.equal(dueAt(reminder({ onDate: '2026-11-20', atTime: '9:00' }), NOW)?.getTime(), new Date(2026, 10, 20, 9, 0).getTime());
    assert.equal(dueAt(reminder({ onDate: '2026-11-20' }), NOW), null);
  });
  it('dueAt: feste Tage am nächsten dieser Tage, heute nur wenn noch offen', () => {
    assert.equal(dueAt(reminder({ weekdays: [3], atTime: '18:00' }), NOW)?.getTime(), new Date(2026, 10, 18, 18, 0).getTime());
    assert.equal(dueAt(reminder({ weekdays: [3], atTime: '18:00', doneToday: true }), NOW)?.getTime(), new Date(2026, 10, 25, 18, 0).getTime());
    assert.equal(dueAt(reminder({ perWeek: 3 }), NOW), null);
  });
  it('dueAt: feste Tage mit „bis“ zum „bis“ (2026-11-16)', () => {
    assert.equal(dueAt(reminder({ weekdays: [3, 5], untilTime: '10:30' }), NOW)?.getTime(), new Date(2026, 10, 18, 10, 30).getTime());
    assert.equal(dueAt(reminder({ weekdays: [3], atTime: '9:00', untilTime: '11:00' }), NOW)?.getTime(), new Date(2026, 10, 18, 11, 0).getTime());
  });
});

describe('Datum eingeben', () => {
  it('ohne Jahr: der nächste solche Tag', () => {
    assert.equal(parseDate('24.12', NOW), '2026-12-24');
    assert.equal(parseDate('24.12.', NOW), '2026-12-24');
    assert.equal(parseDate('1.3', NOW), '2027-03-01');
  });
  it('mit Jahr, zwei- oder vierstellig', () => {
    assert.equal(parseDate('24.12.26', NOW), '2026-12-24');
    assert.equal(parseDate('24.12.2027', NOW), '2027-12-24');
  });
  it('vergangene oder ungültige Tage ergeben null', () => {
    assert.equal(parseDate('1.1.2026', NOW), null);
    assert.equal(parseDate('31.2.2027', NOW), null);
    assert.equal(parseDate('morgen', NOW), null);
  });
  it('29.02. springt zum nächsten Schaltjahr', () => assert.equal(parseDate('29.2', NOW), '2028-02-29'));
});

describe('Markierung im Post', () => {
  it('großer Anfangsbuchstabe und Stand der Woche, höchstens das Ziel', () => {
    assert.equal(capitalize('joggen gehen'), 'Joggen gehen');
    assert.equal(routineLabel(reminder({ perWeek: 4, doneThisWeek: 1 })), 'Joggen gehen 2/4');
    assert.equal(routineLabel(reminder({ perWeek: 2, doneThisWeek: 5 })), 'Joggen gehen 2/2');
  });
});

describe('Feld „Bis“ mit Tag', () => {
  it('nur Uhrzeit', () => assert.deepEqual(parseUntil('18:00', NOW), { time: '18:00' }));
  it('nur Tag', () => assert.deepEqual(parseUntil('22.11.', NOW), { date: '2026-11-22' }));
  it('Tag ohne Punkt am Ende', () => assert.deepEqual(parseUntil('22.11', NOW), { date: '2026-11-22' }));
  it('Tag und Uhrzeit', () => assert.deepEqual(parseUntil('22.11. 18:00', NOW), { date: '2026-11-22', time: '18:00' }));
  it('Tag, um Uhrzeit', () => assert.deepEqual(parseUntil('22.11., um 9:30', NOW), { date: '2026-11-22', time: '9:30' }));
  it('Unsinn', () => {
    assert.equal(parseUntil('22.11. abends', NOW), null);
    assert.equal(parseUntil('31.02.', NOW), null);
    assert.equal(parseUntil('', NOW), null);
  });
});

describe('Einmal aussetzen', () => {
  it('senkt das Wochenziel, der Balken behält alle Striche', () => {
    const r = reminder({ perWeek: 5, skippedThisWeek: 1 });
    assert.equal(goalOf(r), 4);
    assert.equal(plannedGoalOf(r), 5);
    assert.equal(goalOf({ weekdays: [1, 3, 5], skippedThisWeek: 1 }), 2);
    assert.equal(goalOf({ perWeek: 1, skippedThisWeek: 1 }), 0);
  });
  it('einmalige zählen Aussetzer nicht', () => assert.equal(goalOf({ onDate: '2026-11-20', skippedThisWeek: 1 }), 1));
  it('geht bei offenen wiederkehrenden, solange der Vorrat reicht', () => {
    assert.equal(canSkip(reminder({ perWeek: 5, doneThisWeek: 1 }), 1, NOW), true);
    assert.equal(canSkip(reminder({ perWeek: 5, skippedThisWeek: 1 }), 1, NOW), true);
    assert.equal(canSkip(reminder({ perWeek: 5 }), 0, NOW), false);
    assert.equal(canSkip(reminder({ perWeek: 5, doneToday: true, doneThisWeek: 1 }), 1, NOW), false);
    assert.equal(canSkip(reminder({ perWeek: 2, doneThisWeek: 2 }), 1, NOW), false);
    assert.equal(canSkip(reminder({ onDate: '2026-11-18', untilTime: '18:00' }), 1, NOW), false);
  });
  it('feste Tage nur an einem ihrer Tage', () => {
    assert.equal(canSkip(reminder({ weekdays: [3] }), 1, NOW), true);
    assert.equal(canSkip(reminder({ weekdays: [1] }), 1, NOW), false);
  });
  it('heute ausgesetzt ist nicht mehr fällig', () => {
    assert.equal(dueToday(reminder({ weekdays: [3], skippedToday: true, skippedThisWeek: 1 }), NOW), false);
    assert.equal(dueToday(reminder({ perWeek: 3, skippedToday: true, skippedThisWeek: 1 }), NOW), false);
    assert.equal(dueAt(reminder({ weekdays: [3], atTime: '18:00', skippedToday: true }), NOW)?.getTime(), new Date(2026, 10, 25, 18, 0).getTime());
  });
});

describe('Pausentage: ein Vorrat pro Woche für alle Habits (Maria, 2026-12-29)', () => {
  it('jedes Habit mit mehr als 2 Einheiten bringt einen ein', () => {
    assert.equal(pausesLeft([reminder({ perWeek: 3 }), reminder({ weekdays: [1, 3, 5] })]), 2);
    assert.equal(pausesLeft([reminder({ perWeek: 2 }), reminder({ weekdays: [1, 4] }), reminder({ perWeek: 1 })]), 0);
    assert.equal(pausesLeft([reminder({ onDate: '2026-11-25' })]), 0);
  });
  it('genommene zählen über alle Habits, auch an Habits mit 1 oder 2 Einheiten', () => {
    assert.equal(pausesLeft([reminder({ perWeek: 3 }), reminder({ perWeek: 5 }), reminder({ perWeek: 2, skippedThisWeek: 1 })]), 1);
    assert.equal(pausesLeft([reminder({ perWeek: 3, skippedThisWeek: 2 }), reminder({ perWeek: 5 })]), 0);
  });
  it('nie unter null, wenn schon mehr genommen sind', () => {
    assert.equal(pausesLeft([reminder({ perWeek: 3, skippedThisWeek: 3 })]), 0);
  });
});

describe('Auf morgen schieben', () => {
  // NOW ist Mittwoch: ab morgen bleiben Do bis So, also 4 Tage
  it('x-mal pro Woche, solange das Ziel ab morgen noch zu schaffen ist', () => {
    assert.equal(canPostpone(reminder({ perWeek: 1 }), NOW), true);
    assert.equal(canPostpone(reminder({ perWeek: 4 }), NOW), true);
    assert.equal(canPostpone(reminder({ perWeek: 5 }), NOW), false);
    assert.equal(canPostpone(reminder({ perWeek: 5, doneThisWeek: 1 }), NOW), true);
    assert.equal(canPostpone(reminder({ perWeek: 2, doneThisWeek: 2 }), NOW), false);
  });
  it('sonntags nicht: morgen ist schon die nächste Woche', () => {
    assert.equal(canPostpone(reminder({ perWeek: 1 }), new Date(2026, 10, 22, 10, 0)), false);
  });
  it('nicht, wenn heute schon erledigt, ausgesetzt oder geschoben', () => {
    assert.equal(canPostpone(reminder({ perWeek: 3, doneToday: true, doneThisWeek: 1 }), NOW), false);
    assert.equal(canPostpone(reminder({ perWeek: 3, skippedToday: true, skippedThisWeek: 1 }), NOW), false);
    assert.equal(canPostpone(reminder({ perWeek: 3, postponedToday: true }), NOW), false);
  });
  it('einmalig nur von heute, feste Tage nie', () => {
    assert.equal(canPostpone(reminder({ onDate: '2026-11-18', untilTime: '18:00' }), NOW), true);
    assert.equal(canPostpone(reminder({ onDate: '2026-11-19', untilTime: '18:00' }), NOW), false);
    assert.equal(canPostpone(reminder({ weekdays: [3] }), NOW), false);
  });
  it('geschoben ist heute weder fällig noch auszusetzen, und heute zählt nicht mehr als offener Tag', () => {
    const r = reminder({ perWeek: 3, postponedToday: true });
    assert.equal(dueToday(r, NOW), false);
    assert.equal(canSkip(r, 1, NOW), false);
    assert.equal(outOfReachOf(reminder({ perWeek: 5, postponedToday: true }), NOW), 1);
  });
});

describe('Nicht mehr zu schaffen', () => {
  // NOW ist Mittwoch: Mi bis So sind 5 Tage
  it('x-mal pro Woche: mehr offen als Tage übrig', () => {
    assert.equal(outOfReachOf(reminder({ perWeek: 7, doneThisWeek: 0 }), NOW), 2);
    assert.equal(outOfReachOf(reminder({ perWeek: 5, doneThisWeek: 1 }), NOW), 0);
    assert.equal(outOfReachOf(reminder({ perWeek: 7, doneThisWeek: 1, doneToday: true }), NOW), 2);
  });
  it('feste Tage: vergangene Tage ohne Haken sind weg', () => {
    assert.equal(outOfReachOf(reminder({ weekdays: [1, 3, 5] }), NOW), 1);
    assert.equal(outOfReachOf(reminder({ weekdays: [1, 3, 5], skippedToday: true, skippedThisWeek: 1 }), NOW), 1);
  });
  it('einmalige nie', () => assert.equal(outOfReachOf(reminder({ onDate: '2026-11-18' }), NOW), 0));
});

test('dayState: ganz, teilweise, ausgefallen', () => {
  assert.deepEqual(dayState(3, 0), { state: 'all', share: 1 });
  assert.deepEqual(dayState(1, 3), { state: 'partial', share: 0.25 });
  assert.deepEqual(dayState(0, 2), { state: 'missed', share: 0 });
  assert.deepEqual(dayState(0, 0), { state: 'none', share: 0 });
});

describe('Überfällig (Maria, 2026-12-22: „Verpasstes bleibt liegen“)', () => {
  const gestern = localDate(addDays(-1, NOW));
  it('Pflicht-Aufgabe von gestern ist überfällig und heute fällig', () => {
    const r = reminder({ onDate: gestern, untilTime: '23:59', required: true });
    assert.equal(isOverdue(r, NOW), true);
    assert.equal(dueToday(r, NOW), true);
    assert.equal(canPostpone(r, NOW), true);
  });
  it('heute erledigt ruht sie', () => {
    const r = reminder({ onDate: gestern, untilTime: '23:59', required: true, doneToday: true, doneThisWeek: 1 });
    assert.equal(dueToday(r, NOW), false);
    assert.equal(canPostpone(r, NOW), false);
  });
  it('Termine und optionale Aufgaben sind nie überfällig', () => {
    assert.equal(isOverdue(reminder({ onDate: gestern, atTime: '9:00', required: true }), NOW), false);
    assert.equal(isOverdue(reminder({ onDate: gestern, untilTime: '18:00', required: false }), NOW), false);
  });
  it('heute ist nicht überfällig', () => {
    assert.equal(isOverdue(reminder({ onDate: localDate(NOW), untilTime: '18:00', required: true }), NOW), false);
  });
});

describe('Titelgröße nach Platz (Maria, 2026-12-22)', () => {
  it('kurzer Titel groß, langer klein, kein Wort bricht', () => {
    assert.equal(titleFit('Töpfe für Larisa besorgen', 342), 'large');
    assert.equal(titleFit('Wohngeld-Unterlagen kopieren und zur Beratung mitnehmen, dazu Kontoauszüge der letzten drei Monate', 342), 'base');
    assert.notEqual(titleFit('Steuererklärungsunterlagen', 300), 'large');
    assert.equal(titleFit('Joggen', 0), 'base');
  });
});

describe('Me-Challenge mit Dauer', () => {
  it('zählt den Tag ab dem ersten Tag', () => {
    assert.deepEqual(challengeDay({ challengeDays: 30, challengeFrom: '2026-11-07' }, NOW), { day: 12, of: 30, over: false });
    assert.deepEqual(challengeDay({ challengeDays: 30, challengeFrom: '2026-11-18' }, NOW), { day: 1, of: 30, over: false });
  });
  it('ohne Dauer oder vor dem Start nichts, danach vorbei', () => {
    assert.equal(challengeDay({}, NOW), null);
    assert.equal(challengeDay({ challengeDays: 30, challengeFrom: '2026-11-19' }, NOW), null);
    assert.deepEqual(challengeDay({ challengeDays: 7, challengeFrom: '2026-11-01' }, NOW), { day: 7, of: 7, over: true });
  });
});
