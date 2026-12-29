import { test } from 'node:test';
import assert from 'node:assert/strict';

import { localRest, type LocalDb, type Row } from '../packages/daten/lib/localRest';

// PostgREST im Kleinen für die Vorführung des Kalenders (packages/daten/lib/presentationKalender.ts)
function db(rows: Row[] = []): LocalDb {
  let n = 0;
  return {
    tables: new Map([['reminders', rows.map((r) => ({ ...r }))]]),
    maxRows: 4,
    maxBody: 1000,
    limitMessage: 'voll',
    defaults: () => ({ id: `neu-${++n}`, user_id: 'ich' }),
    keyOf: () => ['id'],
  };
}
const base = 'https://x.supabase.co/rest/v1/reminders';
const rows = [
  { id: 'a', want: 'Yoga', on_date: null, at_time: '08:00', archived_at: null, created_at: '2026-12-01T08:00:00+00:00', weekdays: [1, 4] },
  { id: 'b', want: 'Zahnarzt', on_date: '2026-12-29', at_time: '12:30', archived_at: null, created_at: '2026-12-02T08:00:00+00:00', weekdays: null },
  { id: 'c', want: 'Alt', on_date: '2026-11-01', at_time: null, archived_at: '2026-11-02T10:00:00Z', created_at: '2026-11-01T08:00:00+00:00', weekdays: null },
];
const get = async (d: LocalDb, q: string, headers: Record<string, string> = {}) => {
  const res = await localRest(d, new Request(`${base}?${q}`, { headers }), 'reminders');
  return { status: res.status, body: res.status === 204 ? null : await res.json(), range: res.headers.get('content-range') };
};

test('Filter wie die App: is.null, or, in, gte, cs, not', async () => {
  const d = db(rows);
  assert.deepEqual((await get(d, 'select=*&archived_at=is.null&order=created_at')).body.map((r: Row) => r.id), ['a', 'b']);
  assert.deepEqual((await get(d, 'select=id&or=(on_date.is.null,on_date.gte.2026-12-01)')).body.map((r: Row) => r.id), ['a', 'b']);
  assert.deepEqual((await get(d, 'select=id&id=in.(%22b%22,c)')).body.map((r: Row) => r.id), ['b', 'c']);
  assert.deepEqual((await get(d, 'select=id&weekdays=cs.{4}')).body.map((r: Row) => r.id), ['a']);
  assert.deepEqual((await get(d, 'select=id&archived_at=not.is.null')).body.map((r: Row) => r.id), ['c']);
  // Zeitpunkte in anderer Schreibweise der Zeitzone
  assert.deepEqual((await get(d, 'select=id&created_at=gte.2026-12-01T09:00:00%2B01:00')).body.map((r: Row) => r.id), ['a', 'b']);
});

test('order desc mit NULL zuerst, limit, eine Zeile, Anzahl', async () => {
  const d = db(rows);
  assert.deepEqual((await get(d, 'select=id&order=on_date.desc&limit=2')).body.map((r: Row) => r.id), ['a', 'b']);
  const one = await get(d, 'select=*&id=eq.b', { accept: 'application/vnd.pgrst.object+json' });
  assert.equal(one.body.want, 'Zahnarzt');
  const none = await get(d, 'select=*&id=eq.x', { accept: 'application/vnd.pgrst.object+json' });
  assert.equal(none.status, 406);
  const head = await localRest(d, new Request(`${base}?select=id&archived_at=is.null`, { method: 'HEAD' }), 'reminders');
  assert.equal(head.headers.get('content-range'), '*/2');
});

test('insert, update, delete und upsert', async () => {
  const d = db(rows);
  const send = (method: string, q: string, body: unknown, prefer = 'return=representation') =>
    localRest(d, new Request(`${base}?${q}`, { method, body: JSON.stringify(body), headers: { prefer, 'content-type': 'application/json' } }), 'reminders');
  const made = await (await send('POST', 'select=id', { want: 'Kuchen backen' })).json();
  assert.equal(made[0].id, 'neu-1');
  assert.equal(made[0].user_id, 'ich');
  await send('PATCH', 'id=eq.neu-1', { at_time: '15:00' }, '');
  assert.equal((await get(d, 'select=*&id=eq.neu-1')).body[0].at_time, '15:00');
  // upsert: gleicher Schlüssel ändert, nichts kommt dazu
  await send('POST', 'on_conflict=id', { id: 'a', want: 'Yoga am Morgen' }, 'resolution=merge-duplicates');
  assert.equal((await get(d, 'select=*&id=eq.a')).body[0].want, 'Yoga am Morgen');
  assert.equal((await get(d, 'select=id')).body.length, 4);
  await send('DELETE', 'id=eq.c', null, '');
  assert.deepEqual((await get(d, 'select=id&order=id')).body.map((r: Row) => r.id), ['a', 'b', 'neu-1']);
});

test('Grenzen: Zeilen je Tabelle und Größe der Anfrage', async () => {
  const d = db(rows);
  const post = (body: unknown) => localRest(d, new Request(base, { method: 'POST', body: JSON.stringify(body) }), 'reminders');
  assert.equal((await post({ want: 'vier' })).status, 201);
  const full = await post({ want: 'fünf' });
  assert.equal(full.status, 400);
  assert.equal((await full.json()).message, 'voll');
  assert.equal((await post({ want: 'x'.repeat(2000) })).status, 400);
});
