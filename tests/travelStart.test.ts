import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { entryBefore, inWeek, isAt, mondayOf, placeWhen, startFor, type TravelPlace } from '../packages/daten/data/travelStart';

const home = { latitude: 51.34, longitude: 12.33 };
const work: TravelPlace = { id: 'w', name: 'Arbeit', point: { latitude: 51.3, longitude: 12.4 }, weekdays: [1, 2, 3, 4, 5], from: '09:00', until: '17:00' };
const night: TravelPlace = { id: 'n', name: 'Nachtdienst', point: { latitude: 51.2, longitude: 12.2 }, weekdays: [6], from: '22:00', until: '06:00' };
// Mittwoch, 30.12.2026, Ortszeit
const at = (hhmm: string, day = 30) => new Date(2026, 11, day, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3)));

describe('Deine Orte: wovon der Kalender rechnet', () => {
  it('Termin davor, der höchstens 2 Stunden vorher endet, geht vor', () => {
    const before = { title: 'Zahnarzt', point: { latitude: 51.0, longitude: 12.0 }, endsAt: at('14:30') };
    assert.equal(startFor({ at: at('16:00'), before, places: [work], home })?.kind, 'before');
    assert.equal(startFor({ at: at('17:00'), before, places: [work], home })?.kind, 'place');
  });
  it('Ort für diese Zeit vor Zuhause', () => {
    assert.deepEqual(startFor({ at: at('16:00'), places: [work], home }), { kind: 'place', name: 'Arbeit', point: work.point });
    // Termin um 17:00: kurz vorher ist die Person noch bei der Arbeit
    assert.equal(startFor({ at: at('17:00'), places: [work], home })?.kind, 'place');
    assert.equal(startFor({ at: at('17:30'), places: [work], home })?.kind, 'home');
    assert.equal(startFor({ at: at('10:00', 27), places: [work], home })?.kind, 'home');
  });
  it('Ohne Tage gilt ein Ort nie von selbst, ohne alles gibt es keinen Start', () => {
    assert.equal(isAt({ ...work, weekdays: undefined }, at('10:00')), false);
    assert.equal(startFor({ at: at('10:00'), places: [], home: null }), null);
  });
  it('Kiez oder eingetragener Ort gilt nur, wenn sonst nichts passt', () => {
    const area = { name: 'Lindenau', point: { latitude: 51.34, longitude: 12.33 } };
    assert.deepEqual(startFor({ at: at('10:00'), places: [], home: null, area }), { kind: 'area', ...area });
    assert.equal(startFor({ at: at('10:00'), places: [], home, area })?.kind, 'home');
    assert.equal(startFor({ at: at('16:00'), places: [work], home: null, area })?.kind, 'place');
    assert.equal(startFor({ at: at('10:00'), places: [], home: null, here: area.point, area })?.kind, 'here');
    assert.equal(startFor({ at: at('10:00'), places: [], home, here: area.point, area })?.kind, 'home');
  });
  it('Über Mitternacht zählt der Morgen zum Tag davor', () => {
    assert.equal(isAt(night, new Date(2027, 0, 2, 23, 0)), true);
    assert.equal(isAt(night, new Date(2027, 0, 3, 5, 0)), true);
    assert.equal(isAt(night, new Date(2027, 0, 3, 23, 0)), false);
  });
  it('Jede zweite Woche: nur in geraden Abständen zur Startwoche, auch über den Jahreswechsel', () => {
    const atelier: TravelPlace = { id: 'a', name: 'Atelier', point: home, weekdays: [3], from: '10:00', until: '18:00', everyOtherFrom: '2026-12-28' };
    assert.equal(isAt(atelier, new Date(2026, 11, 30, 12, 0)), true);
    assert.equal(isAt(atelier, new Date(2027, 0, 6, 12, 0)), false);
    assert.equal(isAt(atelier, new Date(2027, 0, 13, 12, 0)), true);
    assert.equal(isAt(atelier, new Date(2026, 11, 23, 12, 0)), false);
    // Über die Zeitumstellung im März hinweg bleibt der Rhythmus
    assert.equal(inWeek(atelier, new Date(2027, 2, 31, 12, 0)), false);
    assert.equal(inWeek(atelier, new Date(2027, 3, 7, 12, 0)), true);
    assert.equal(mondayOf(new Date(2027, 0, 3, 23, 0)).getDate(), 28);
  });
  it('Zeile in der Liste', () => {
    const short = (d: number) => ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][d - 1];
    assert.equal(placeWhen(work, short), 'Mo–Fr · 9–17 Uhr');
    assert.equal(placeWhen({ weekdays: [1, 3], from: '08:30', until: '12:00' }, short), 'Mo, Mi · 8:30–12 Uhr');
    assert.equal(placeWhen({ weekdays: [1, 2, 3, 4, 5, 6, 7] }, short), 'täglich');
    assert.equal(placeWhen({}, short), '');
    assert.equal(placeWhen({ weekdays: [3], from: '10:00', until: '18:00', everyOtherFrom: '2026-12-28' }, short), 'Mi, jede 2. Woche · 10–18 Uhr');
  });
});

describe('Termin davor aus allen Terminen (Deine Orte)', () => {
  const none = { list: [], events: [] };
  it('eigener Termin mit „von … bis“ zählt, der zuletzt endende gewinnt', () => {
    const list = [
      { id: 'a', want: 'Zahnarzt', onDate: '2026-12-30', atTime: '13:00', untilTime: '14:00', place: 'Praxis' },
      { id: 'b', want: 'Bank', onDate: '2026-12-30', atTime: '14:30', place: 'Sparkasse' },
    ];
    const hit = entryBefore(at('16:00'), { ...none, list });
    assert.equal(hit?.title, 'Bank');
    assert.equal(hit?.endsAt.getTime(), at('14:30').getTime());
  });
  it('verbundene Kalender und gemeinsame Kalender zählen, Absagen nicht', () => {
    const events = [{ id: 'e', title: 'Chor', start: at('13:00').toISOString(), end: at('15:00').toISOString(), allDay: false, location: 'Kirche' }];
    const group = [
      { id: 'g', want: 'Elternabend', weekdays: [3], atTime: '15:00', untilTime: '15:30', place: 'Schule', people: [{ userId: 'me', answer: 'no' }] },
    ];
    assert.equal(entryBefore(at('16:00'), { list: [], events, group, me: 'me' })?.title, 'Chor');
    assert.equal(entryBefore(at('16:00'), { list: [], events, group: [{ ...group[0], people: [] }], me: 'me' })?.title, 'Elternabend');
  });
  it('mehr als 2 Stunden vorher, am selben Ort, Fristen und der Termin selbst zählen nicht', () => {
    const list = [
      { id: 'x', want: 'Frist', onDate: '2026-12-30', untilTime: '15:00', place: 'Amt' },
      { id: 'y', want: 'Früh', onDate: '2026-12-30', atTime: '09:00', place: 'Arbeit' },
      { id: 'z', want: 'Hier', onDate: '2026-12-30', atTime: '15:00', place: 'Café' },
      { id: 'self', want: 'Selbst', onDate: '2026-12-30', atTime: '15:30', place: 'Park' },
    ];
    assert.equal(entryBefore(at('16:00'), { ...none, list }, { id: 'self', place: 'Café' }), null);
  });
});
