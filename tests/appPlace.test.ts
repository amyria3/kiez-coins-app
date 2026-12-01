import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findGroup, groupSegment, nameSlug, placeParts, readPlace, sameParts } from '../src/lib/appPlace';

const party = { id: '3f9a1c2e-0000-4000-8000-000000000001', name: 'Party-Party' };
const hof = { id: 'a1b2c3d4-0000-4000-8000-000000000002', name: 'Hof Kastanienallee' };
const party2 = { id: 'beef0000-0000-4000-8000-000000000003', name: 'Party Party' };

test('Gruppennamen werden zu Wörtern der Adresse', () => {
  assert.equal(nameSlug('Party-Party'), 'party-party');
  assert.equal(nameSlug('Hof Kastanienallee'), 'hof-kastanienallee');
  assert.equal(nameSlug('Süße Grüße!'), 'suesse-gruesse');
  assert.equal(nameSlug('  01 Café  '), '01-cafe');
  assert.equal(nameSlug('🎉'), '');
});

test('Gleiche Namen unter den eigenen Gruppen bekommen den Id-Anfang', () => {
  assert.equal(groupSegment(party, [party, hof]), 'party-party');
  assert.equal(groupSegment(party, [party, party2]), 'party-party-3f9a');
  assert.equal(groupSegment(party2, [party, party2]), 'party-party-beef');
  assert.equal(groupSegment({ id: 'x1', name: '🎉' }, []), 'x1');
});

test('Gruppe aus der Adresse finden', () => {
  assert.equal(findGroup('party-party', [party, hof]), party);
  assert.equal(findGroup('Party-Party', [party, hof]), party);
  assert.equal(findGroup(hof.id, [party, hof]), hof);
  assert.equal(findGroup('party-party-beef', [party, party2]), party2);
  assert.equal(findGroup('umbenannt', [party, hof]), undefined);
  assert.equal(findGroup(undefined, [party]), undefined);
});

test('Ort lesen und schreiben', () => {
  assert.deepEqual(readPlace(['gruppen', 'party-party']), { mode: 'groups', group: 'party-party' });
  assert.deepEqual(readPlace('kiez'), { mode: 'kiez' });
  assert.deepEqual(readPlace(['routine']), { routine: true });
  assert.deepEqual(readPlace(['gruppe']), { mode: 'groups' });
  assert.deepEqual(readPlace(['quatsch']), {});
  assert.deepEqual(readPlace(undefined), {});
  assert.deepEqual(placeParts({ mode: 'groups', group: 'party-party' }), ['gruppen', 'party-party']);
  assert.deepEqual(placeParts({ mode: 'everywhere' }), ['ueberall']);
  assert.deepEqual(placeParts({ routine: true }), ['routine']);
  assert.ok(sameParts(['Gruppen', 'party-party'], ['gruppen', 'party-party']));
  assert.ok(!sameParts(['gruppen'], ['gruppen', 'party-party']));
});
