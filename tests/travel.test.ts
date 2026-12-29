import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { airKm, estimateMinutes, leaveAt, travelKey, travelOf, type Travel } from '../packages/daten/data/travel';
import type { DayRow } from '../packages/daten/data/dayRows';

const row = (r: Partial<DayRow>): DayRow => ({ key: 'r:1', source: 'reminder', id: '1', title: 'Zahnarzt', sign: 'termin', past: false, time: '12:30', ...r });
const all = new Map<string, Travel>([[travelKey('reminder', '1'), { mode: 'transit', minutes: 18, estimated: false }], [travelKey('calendar', 'e1'), { mode: 'bike', minutes: 10, estimated: true }]]);

describe('Fahrzeit (Blatt F)', () => {
  it('Losfahren 18 Minuten vor 12:30 ist 12:12', () => {
    assert.equal(leaveAt('12:30', 18), '12:12');
    assert.equal(leaveAt('00:10', 30), '00:00');
  });
  it('findet die Fahrzeit je Art: eigene und verbundene', () => {
    assert.equal(travelOf(row({}), all)?.minutes, 18);
    assert.equal(travelOf(row({ source: 'event', id: 'e1', key: 'e:e1' }), all)?.mode, 'bike');
  });
  it('keine Fahrzeit ohne Uhrzeit, bei Frist, vorbei oder bei Gemerktem', () => {
    assert.equal(travelOf(row({ time: undefined }), all), undefined);
    assert.equal(travelOf(row({ until: true }), all), undefined);
    assert.equal(travelOf(row({ past: true }), all), undefined);
    assert.equal(travelOf(row({ source: 'saved' }), all), undefined);
  });
});

describe('Fahrzeit schätzen', () => {
  // Leipzig: Lindenau (Philippuskirche) und Connewitz, etwa 4,5 km Luftlinie
  const lindenau = { latitude: 51.335, longitude: 12.333 };
  const connewitz = { latitude: 51.305, longitude: 12.381 };
  it('Luftlinie in km', () => {
    const km = airKm(lindenau, connewitz);
    assert.ok(km > 4.4 && km < 4.8, String(km));
  });
  it('Fahrrad schneller als Öffentliche, auf 5 Minuten gerundet', () => {
    assert.equal(estimateMinutes(lindenau, connewitz, 'bike'), 25);
    assert.equal(estimateMinutes(lindenau, connewitz, 'transit'), 30);
    assert.equal(estimateMinutes(lindenau, lindenau, 'bike'), 5);
  });
});
