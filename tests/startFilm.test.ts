import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { localDay, startFilmDue } from '../packages/ui/lib/startFilmDay';

describe('Startfilm einmal am Tag', () => {
  it('läuft beim ersten Start überhaupt', () => {
    assert.equal(startFilmDue(null, new Date(2026, 11, 27, 9, 0)), true);
  });
  it('läuft am selben Tag nicht noch einmal', () => {
    assert.equal(startFilmDue('2026-12-27', new Date(2026, 11, 27, 23, 59)), false);
  });
  it('läuft nach Mitternacht wieder', () => {
    assert.equal(startFilmDue('2026-12-27', new Date(2026, 11, 28, 0, 1)), true);
  });
  it('schreibt den Tag mit führenden Nullen', () => {
    assert.equal(localDay(new Date(2027, 0, 5, 12)), '2027-01-05');
  });
});
