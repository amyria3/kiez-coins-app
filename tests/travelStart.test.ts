import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isAt, placeWhen, startFor, type TravelPlace } from '../packages/daten/data/travelStart';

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
  it('Über Mitternacht zählt der Morgen zum Tag davor', () => {
    assert.equal(isAt(night, new Date(2027, 0, 2, 23, 0)), true);
    assert.equal(isAt(night, new Date(2027, 0, 3, 5, 0)), true);
    assert.equal(isAt(night, new Date(2027, 0, 3, 23, 0)), false);
  });
  it('Zeile in der Liste', () => {
    const short = (d: number) => ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][d - 1];
    assert.equal(placeWhen(work, short), 'Mo–Fr · 9–17 Uhr');
    assert.equal(placeWhen({ weekdays: [1, 3], from: '08:30', until: '12:00' }, short), 'Mo, Mi · 8:30–12 Uhr');
    assert.equal(placeWhen({ weekdays: [1, 2, 3, 4, 5, 6, 7] }, short), 'täglich');
    assert.equal(placeWhen({}, short), '');
  });
});
