// Austausch zwischen Digital Detox und Kalender über die App-Gruppe (packages/ui/lib/detoxKalender.ts)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appsFor, dayTimesChanged, eventKey, heldBlocks, viewFor, type DetoxView } from '../packages/ui/lib/detoxKalender';

const now = new Date('2026-12-30T21:00:00');
const plan = (p: Record<string, unknown>) => ({ id: 'a', name: 'Abends ohne Instagram', mode: 'fromEvening' as const, on: true, appCount: 2, ...p });

test('Sicht für den Kalender: Zeitpläne, Apps und Freigaben', () => {
  const v = viewFor([plan({ releasedUntil: '2026-12-29T08:00:00' })], () => ['a_0'], () => 3, null, now);
  assert.deepEqual(v, { version: 1, plans: [{ id: 'a', name: 'Abends ohne Instagram', mode: 'fromEvening', on: true, apps: 3, schedules: ['a_0'], released: ['2026-12-29T08:00:00'] }] });
  // Ohne Zählung von Apple gilt die Zahl aus der Liste
  assert.equal(viewFor([plan({})], () => [], () => 0, null, now).plans[0].apps, 2);
});

test('Freigaben bleiben 40 Tage, auch wenn releasedUntil schon eine neuere hält', () => {
  const before = viewFor([plan({ releasedUntil: '2026-12-20T08:00:00' })], () => ['a_0'], () => 2, null, now);
  const old: DetoxView = { version: 1, plans: [{ ...before.plans[0], released: ['2026-11-01T08:00:00', '2026-12-20T08:00:00'] }] };
  const v = viewFor([plan({ releasedUntil: '2026-12-29T08:00:00' })], () => ['a_0'], () => 2, old, now);
  assert.deepEqual(v.plans[0].released, ['2026-12-20T08:00:00', '2026-12-29T08:00:00']);
});

test('Gehalten: begonnen und geendet ohne Freigabe dazwischen', () => {
  const start = new Date('2026-12-29T21:00:00').getTime();
  const end = new Date('2026-12-30T08:00:00').getTime();
  const events: Record<string, number> = { [eventKey('a_0', 'intervalDidStart')]: start, [eventKey('a_0', 'intervalDidEnd')]: end + 20_000 };
  const read = (k: string) => events[k] ?? null;
  const view = viewFor([plan({})], () => ['a_0'], () => 2, null, now);
  assert.deepEqual(heldBlocks(view, read), [{ plan: 'a', name: 'Abends ohne Instagram', from: new Date(start), to: new Date(end + 20_000) }]);
  // Im Notfall bis zum Ende freigegeben: nicht geschafft
  const released = viewFor([plan({ releasedUntil: '2026-12-30T08:00:00' })], () => ['a_0'], () => 2, null, now);
  assert.deepEqual(heldBlocks(released, read), []);
  // Eine Freigabe der Sperre davor zählt nicht gegen diese
  const earlier = viewFor([plan({ releasedUntil: '2026-12-29T08:00:00' })], () => ['a_0'], () => 2, null, now);
  assert.equal(heldBlocks(earlier, read).length, 1);
});

test('Läuft noch, nie begonnen, ohne feste Zeit: kein Block', () => {
  const start = new Date('2026-12-30T21:00:00').getTime();
  const end = new Date('2026-12-30T08:00:00').getTime();
  const running = (k: string) => ({ [eventKey('a_0', 'intervalDidStart')]: start, [eventKey('a_0', 'intervalDidEnd')]: end })[k] ?? null;
  assert.deepEqual(heldBlocks(viewFor([plan({})], () => ['a_0'], () => 2, null, now), running), []);
  assert.deepEqual(heldBlocks(viewFor([plan({})], () => ['a_0'], () => 2, null, now), () => null), []);
  const both = (k: string) => (k.endsWith('Start') ? 1 : 2);
  assert.deepEqual(heldBlocks(viewFor([plan({ mode: 'always' }), plan({ id: 'b', mode: 'limit' })], () => ['x'], () => 2, null, now), both), []);
  assert.deepEqual(heldBlocks(null, both), []);
});

test('Apps je Zeile in „Dein Tag“, nur eingeschaltete', () => {
  const v = viewFor([plan({}), plan({ id: 'b', appCount: 4 }), plan({ id: 'c', on: false }), plan({ id: 'd', mode: 'untilEvening', appCount: 1 })], () => [], () => 0, null, now);
  assert.equal(appsFor(v, 'fromEvening'), 6);
  assert.equal(appsFor(v, 'untilEvening'), 1);
  assert.equal(appsFor(null, 'untilEvening'), 0);
});

test('Detox nur nach geänderten Tageszeiten wecken', () => {
  assert.equal(dayTimesChanged(null, { start: '08:00', end: '21:00' }), true);
  assert.equal(dayTimesChanged({ start: '08:00', end: '21:00' }, { start: '08:00', end: '21:00' }), false);
  assert.equal(dayTimesChanged({ start: '08:00', end: '21:00' }, { start: '08:00', end: '19:30' }), true);
});
