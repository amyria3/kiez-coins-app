import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { linkSource, reminderAt } from '../packages/daten/data/habitDetail';

describe('Habit geöffnet (Blatt H)', () => {
  it('Plattform vor dem Link', () => {
    assert.equal(linkSource('https://open.spotify.com/playlist/37i9'), 'Spotify');
    assert.equal(linkSource('youtu.be/abc'), 'YouTube');
    assert.equal(linkSource('https://www.youtube.com/watch?v=x'), 'YouTube');
    assert.equal(linkSource('https://www.auentee.de/shop'), 'auentee.de');
  });
  it('Erinnerung: Uhrzeit minus Vorlauf, Standard je Art, keine bei 0', () => {
    assert.deepEqual(reminderAt('07:30', undefined, 15), { at: '07:15', before: 15 });
    assert.deepEqual(reminderAt('08:00', undefined, undefined), { at: '07:00', before: 60 });
    assert.deepEqual(reminderAt(undefined, '18:00', undefined), { at: '15:00', before: 180 });
    assert.deepEqual(reminderAt('00:30', undefined, 60), { at: '23:30', before: 60 });
    assert.equal(reminderAt('08:00', undefined, 0), null);
    assert.equal(reminderAt(undefined, undefined, 15), null);
  });
});
