import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { dayRows } from '../packages/daten/data/dayRows';
import type { Reminder } from '../packages/daten/data/reminders';
import type { CalendarEvent } from '../packages/daten/data/calendar';
import type { GroupEntry } from '../packages/daten/data/groupEntryDates';

// Montag, 2026-12-28, 10:40 Ortszeit (Blatt F)
const NOW = new Date(2026, 11, 28, 10, 40);
const DAY = '2026-12-28';
const rem = (r: Partial<Reminder> & { id: string; want: string }): Reminder => ({ doneThisWeek: 0, doneToday: false, ...r });
const ev = (e: Partial<CalendarEvent> & { id: string; title: string; start: string }): CalendarEvent => ({ allDay: false, calendar: 'Termine', ...e }) as CalendarEvent;

const list = [
  rem({ id: 'yoga', want: 'Yoga', weekdays: [1, 3], atTime: '08:00', doneToday: true }),
  rem({ id: 'blut', want: 'Blutabnahme', onDate: DAY, atTime: '09:30', untilTime: '10:15' }),
  rem({ id: 'zahn', want: 'Zahnarzt', onDate: DAY, atTime: '12:30', untilTime: '13:30' }),
  rem({ id: 'milch', want: 'Milch kaufen' }),
  rem({ id: 'steuer', want: 'Steuer abgeben', onDate: DAY, untilTime: '18:00' }),
  rem({ id: 'morgen', want: 'Morgen', onDate: '2026-12-29', atTime: '09:00' }),
  rem({ id: 'stapel', want: 'Auf Stapel', stackId: 's1' }),
];
const events = [ev({ id: 'chor', title: 'Chorprobe', start: new Date(2026, 11, 28, 16, 0).toISOString(), location: 'Philippuskirche' })];
const group: GroupEntry[] = [
  {
    id: 'eltern', groupId: 'g', groupName: 'Familie', createdBy: 'tom', createdByName: 'Tom', createdAt: '', want: 'Elternabend', onDate: DAY, atTime: '19:30',
    people: [{ userId: 'me', name: 'Du', answer: 'open' }, { userId: 'tom', name: 'Tom', answer: 'yes' }], done: [],
  },
  { id: 'nein', groupId: 'g', groupName: 'Familie', createdAt: '', want: 'Kann nicht', onDate: DAY, atTime: '11:00', people: [{ userId: 'me', name: 'Du', answer: 'no' }], done: [] },
];

describe('Tagesansicht (Blatt F, 2026-12-28)', () => {
  const view = dayRows(DAY, NOW, { list, events, group, me: 'me' });
  const titles = view.rows.map((r) => r.title);
  it('nach Uhrzeit, ohne Uhrzeit nach der Linie, anderer Tag und Stapel fehlen', () => {
    assert.deepEqual(titles, ['Yoga', 'Blutabnahme', 'Milch kaufen', 'Kann nicht', 'Zahnarzt', 'Chorprobe', 'Steuer abgeben', 'Elternabend']);
    assert.equal(view.nowAt, 2);
  });
  it('Vergangenes grau, Frist und offenes nicht', () => {
    const past = Object.fromEntries(view.rows.map((r) => [r.title, r.past]));
    // „Kann nicht“ bleibt grau stehen wie in KiezCoins, statt zu verschwinden
    assert.deepEqual(past, { Yoga: true, Blutabnahme: true, 'Milch kaufen': false, 'Kann nicht': true, Zahnarzt: false, Chorprobe: false, 'Steuer abgeben': false, Elternabend: false });
  });
  it('Zeichen, Frist, Ende, eingeschoben, Gruppe', () => {
    const by = (t: string) => view.rows.find((r) => r.title === t)!;
    assert.equal(by('Yoga').sign, 'habitDone');
    // Blatt F und G: Zahnarzt von 12:30 bis 13:30 ist ein Termin ●
    assert.equal(by('Zahnarzt').sign, 'termin');
    assert.equal(by('Zahnarzt').endTime, '13:30');
    assert.equal(by('Chorprobe').sign, 'linked');
    assert.equal(by('Steuer abgeben').until, true);
    assert.equal(by('Steuer abgeben').time, '18:00');
    assert.equal(by('Milch kaufen').inserted, true);
    assert.deepEqual(by('Elternabend').group, { name: 'Familie', byName: 'Tom', myAnswer: 'open', with: ['Tom'] });
  });
  it('anderer Tag: keine Linie, Wiederkehrendes am Wochentag', () => {
    const v = dayRows('2026-12-30', NOW, { list, events, group, me: 'me' });
    assert.equal(v.nowAt, null);
    assert.deepEqual(v.rows.map((r) => r.title), ['Yoga']);
    assert.equal(v.rows[0].sign, 'habit');
  });
  it('gemerkte Schaufenster-Termine und Abgesagtes wie in KiezCoins', () => {
    const saved = [
      { id: 'flohmarkt', title: 'Flohmarkt', startsAt: new Date(2026, 11, 28, 14, 0).toISOString(), cancelled: false, showcase: 'Kiezladen' },
      { id: 'lesung', title: 'Lesung', startsAt: new Date(2026, 11, 28, 20, 0).toISOString(), cancelled: true, showcase: 'Buchladen' },
      { id: 'spaeter', title: 'Später', startsAt: new Date(2026, 11, 29, 9, 0).toISOString(), cancelled: false, showcase: 'Kiezladen' },
    ];
    const abgesagt = ev({ id: 'ab', title: 'Abgesagt', start: new Date(2026, 11, 28, 15, 0).toISOString(), status: 'cancelled' });
    const v = dayRows(DAY, NOW, { list: [], events: [...events, abgesagt], saved, group: [], me: 'me' });
    const by = (t: string) => v.rows.find((r) => r.title === t)!;
    assert.deepEqual(v.rows.map((r) => r.title), ['Flohmarkt', 'Abgesagt', 'Chorprobe', 'Lesung']);
    assert.equal(by('Flohmarkt').sign, 'saved');
    assert.equal(by('Flohmarkt').calendar, 'Kiezladen');
    assert.equal(by('Flohmarkt').past, false);
    assert.equal(by('Lesung').cancelled, true);
    assert.equal(by('Lesung').past, true);
    assert.equal(by('Abgesagt').cancelled, true);
    assert.equal(by('Chorprobe').cancelled, undefined);
  });
});

// Blatt M (Maria Arkadieff, 2026-12-28 23:43: „Ja passt“): Tagesbeginn 08:00 und Feierabend 21:00
describe('Tagesbeginn und Feierabend (Blatt M)', () => {
  const times = { start: '08:00', end: '21:00' };
  const m = [
    rem({ id: 'joga', want: '15 min Joga jeden Tag', weekdays: [1, 2, 3, 4, 5, 6, 7], fitsEarly: true, fitsLate: true }),
    rem({ id: 'tatum', want: 'Tatum anrufen', weekdays: [1, 2, 3, 4, 5, 6, 7] }),
    rem({ id: 'klavier', want: 'Klavier 1h', perWeek: 5 }),
    rem({ id: 'sendung', want: 'Sendung zurückschicken' }),
    rem({ id: 'antrag', want: 'Antrag abschicken', onDate: DAY, untilTime: '23:59' }),
    rem({ id: 'zahn', want: 'Zahnarzt', onDate: DAY, atTime: '09:30', untilTime: '10:30' }),
  ];
  it('abends: nur „passt auch spät“ eingeschoben, Frist bleibt, Habits ohne Luft bleiben, der Rest morgen', () => {
    const v = dayRows(DAY, new Date(2026, 11, 28, 22, 31), { list: m, events: [], times });
    const after = v.rows.slice(v.nowAt ?? 0).map((r) => r.title);
    assert.deepEqual(after, ['15 min Joga jeden Tag', 'Antrag abschicken', 'Tatum anrufen', 'Klavier 1h', 'Sendung zurückschicken']);
    assert.equal(v.rows.find((r) => r.id === 'joga')?.fits, 'late');
    assert.equal(v.rows.find((r) => r.id === 'tatum')?.inserted, undefined);
    assert.equal(v.section?.kind, 'tomorrow');
    assert.equal(v.rows[v.section!.at].title, 'Klavier 1h');
    assert.equal(v.rows.find((r) => r.id === 'klavier')?.habit?.left, 5);
  });
  it('am Sonntag hat Klavier keine Luft mehr und bleibt bei heute', () => {
    const sunday = '2027-01-03';
    const v = dayRows(sunday, new Date(2027, 0, 3, 22, 0), { list: m.map((r) => (r.id === 'klavier' ? { ...r, doneThisWeek: 4 } : r)), events: [], times });
    assert.ok(v.rows.findIndex((r) => r.id === 'klavier') < v.section!.at);
  });
  it('morgens: nur „passt auch früh“ eingeschoben, der Rest unter „Ab 08:00“ vor den Terminen ab dann', () => {
    const v = dayRows(DAY, new Date(2026, 11, 28, 7, 10), { list: m, events: [], times });
    assert.deepEqual(
      v.rows.map((r) => r.title),
      ['15 min Joga jeden Tag', 'Tatum anrufen', 'Klavier 1h', 'Sendung zurückschicken', 'Antrag abschicken', 'Zahnarzt'],
    );
    assert.deepEqual(v.section, { at: 1, kind: 'later', from: '08:00' });
    assert.equal(v.rows[0].fits, 'early');
  });
  it('tagsüber wie bisher alles eingeschoben', () => {
    const v = dayRows(DAY, new Date(2026, 11, 28, 12, 0), { list: m, events: [], times });
    assert.equal(v.section, undefined);
    assert.ok(v.rows.filter((r) => !r.time).every((r) => r.inserted));
  });
});

describe('Lange Überfälliges hinter den Terminen (Maria Arkadieff, 2026-12-29)', () => {
  // Ihr Beispiel: „Simons Webseite“ seit Tagen überfällig, in anderthalb Stunden ein Termin
  const NOW29 = new Date(2026, 11, 29, 12, 40);
  const DAY29 = '2026-12-29';
  const list29 = [
    rem({ id: 'web', want: 'Simons Webseite', onDate: '2026-12-24' }),
    rem({ id: 'alt', want: 'Noch älter', onDate: '2026-12-20' }),
    rem({ id: 'gestern', want: 'Paket abholen', onDate: '2026-12-28' }),
    rem({ id: 'milch', want: 'Milch kaufen' }),
    rem({ id: 'arzt', want: 'Arzt', onDate: DAY29, atTime: '14:10' }),
  ];
  const events29 = [ev({ id: 'abend', title: 'Abendessen', start: new Date(2026, 11, 29, 19, 0).toISOString() })];
  const titlesAt = (now: Date, times?: { start: string; end: string }) =>
    dayRows(DAY29, now, { list: list29, events: events29, times }).rows.map((r) => r.title);

  it('ein heutiger Termin steht über dem, was seit Tagen überfällig ist, je älter, desto weiter unten', () => {
    assert.deepEqual(titlesAt(NOW29), ['Paket abholen', 'Milch kaufen', 'Arzt', 'Abendessen', 'Simons Webseite', 'Noch älter']);
  });
  it('seit gestern Überfälliges steht vorn bei dem, was ohne Uhrzeit offen ist, und ist nicht eingeschoben', () => {
    const rows = dayRows(DAY29, NOW29, { list: list29, events: events29 }).rows;
    const paket = rows.find((r) => r.id === 'gestern');
    assert.equal(paket?.overdue, true);
    assert.equal(paket?.inserted, undefined);
    assert.equal(rows.find((r) => r.id === 'milch')?.inserted, true);
  });
  it('verschwindet nicht: abends wartet es unter „Morgen zu tun“, ganz hinten', () => {
    const view = dayRows(DAY29, new Date(2026, 11, 29, 22, 0), { list: list29, events: events29, times: { start: '08:00', end: '21:00' } });
    const titles = view.rows.map((r) => r.title);
    assert.deepEqual(titles.slice(-2), ['Simons Webseite', 'Noch älter']);
    assert.equal(view.section?.kind, 'tomorrow');
    assert.ok(view.rows.filter((r) => r.overdue).every((r) => r.waiting));
  });
});
