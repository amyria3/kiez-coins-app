import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { dropTime } from '../packages/daten/data/dropTime';

const row = (time: string, endTime?: string) => ({ time, endTime, title: time });
const at = (h: number, m = 0) => h * 60 + m;
const day = { from: at(9), end: at(21) };

describe('dropTime: Vorschlag greifen und einschieben', () => {
  it('oben in der Lücke: gleich nach dem, was darüber endet, auf fünf Minuten genau', () => {
    const r = dropTime({ above: [row('10:00', '12:12')], below: [row('15:00', '16:00')], length: 30, from: at(10, 40), end: at(21), fraction: 0 });
    assert.deepEqual(r, { start: at(12, 15), freeUntil: at(15) });
  });

  it('unten in der Lücke: so spät, dass die Dauer noch vor den nächsten Termin passt', () => {
    const r = dropTime({ above: [row('10:00', '12:12')], below: [row('15:00', '16:00')], length: 30, from: at(10, 40), end: at(21), fraction: 1 });
    assert.equal(r.start, at(14, 30));
  });

  it('dazwischen in Viertelstunden', () => {
    // Plätze 12:00, 12:15, 12:30, 12:45, 13:00, 13:15, 13:30 → Mitte 12:45
    const r = dropTime({ above: [row('10:00', '12:00')], below: [row('14:00')], length: 30, ...day, fraction: 0.5 });
    assert.equal(r.start, at(12, 45));
  });

  it('nie vor jetzt', () => {
    const r = dropTime({ above: [], below: [row('15:00')], length: 30, from: at(10, 41), end: at(21), fraction: 0 });
    assert.equal(r.start, at(10, 45));
  });

  it('nach dem letzten Termin bis zum Feierabend', () => {
    const r = dropTime({ above: [row('18:00', '19:00')], below: [], length: 30, from: at(10), end: at(21), fraction: 1 });
    assert.deepEqual(r, { start: at(20, 30), freeUntil: at(21) });
  });

  it('zu kleine Lücke: Viertelstunden zwischen den Beginnen, ohne „frei bis“', () => {
    const tight = { above: [row('10:00', '11:00')], below: [row('11:10')], length: 30, ...day };
    assert.deepEqual(dropTime({ ...tight, fraction: 0 }), { start: at(10) });
    assert.deepEqual(dropTime({ ...tight, fraction: 1 }), { start: at(11) });
  });

  it('bleibt, wo sie liegt: nie nach dem Beginn darunter, auch wenn darüber noch etwas läuft', () => {
    // Chorprobe 17:00–18:30 darüber, darunter die Frist 18:00 und Klavier 18:00
    const below = [{ time: '18:00', until: true, title: 'Steuer' }, row('18:00')];
    for (const fraction of [0, 0.5, 1]) {
      const r = dropTime({ above: [row('17:00', '18:30')], below, length: 30, ...day, fraction });
      assert.ok(r.start >= at(17) && r.start < at(18), `${fraction}: ${r.start}`);
      assert.equal(r.freeUntil, undefined);
    }
  });

  it('Termin ohne Ende belegt eine Stunde, Fristen belegen nichts', () => {
    const r = dropTime({ above: [row('12:00'), { time: '13:00', until: true, title: 'Frist' }], below: [], length: 30, ...day, fraction: 0 });
    assert.equal(r.start, at(13));
  });
});
