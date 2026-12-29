import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Offline, retryable, sameValue, userOfAuth, uuid4, type OfflineEvent } from '../packages/daten/lib/offline/core';

// Speichern ohne Netz (packages/daten/lib/offline/core.ts): Server, Netz und Speicher sind hier nachgebaut
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', role: 'authenticated' })}.x`;
const AUTH = { authorization: `Bearer ${JWT}`, apikey: 'k' };
const BASE = 'https://x.supabase.co/rest/v1';

type Call = { method: string; url: string; body: string | null };

function setup() {
  const store = new Map<string, string>();
  const server = new Map<string, Record<string, unknown>[]>([['reminders', [{ id: 'a', want: 'Yoga', at_time: '08:00:00', archived_at: null, created_at: '2026-12-01T08:00:00+00:00' }]], ['reminder_done', []]]);
  const calls: Call[] = [];
  const events: OfflineEvent[] = [];
  const net = { up: true, reject: null as null | { status: number; body: object } };
  const fetch = async (req: Request): Promise<Response> => {
    const body = req.method === 'GET' ? null : await req.text();
    calls.push({ method: req.method, url: req.url, body });
    if (!net.up) throw new TypeError('Network request failed');
    if (net.reject && req.method !== 'GET') return new Response(JSON.stringify(net.reject.body), { status: net.reject.status });
    const url = new URL(req.url);
    const table = url.pathname.split('/').pop()!;
    const rows = server.get(table) ?? [];
    const id = url.searchParams.get('id')?.replace('eq.', '');
    if (req.method === 'GET') return new Response(JSON.stringify(id ? rows.filter((r) => r.id === id) : rows), { status: 200 });
    if (req.method === 'POST') {
      const row = JSON.parse(body!);
      if (rows.some((r) => r.id === row.id)) return new Response(JSON.stringify({ code: '23505' }), { status: 409 });
      rows.push({ id: row.id ?? 'srv', ...row });
      server.set(table, rows);
      return new Response(null, { status: 201 });
    }
    if (req.method === 'PATCH') {
      for (const r of rows) if (r.id === id) Object.assign(r, JSON.parse(body!));
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 204 });
  };
  const offline = new Offline({
    fetch,
    storage: { get: async (k) => store.get(k) ?? null, set: async (k, v) => void store.set(k, v), remove: async (k) => void store.delete(k), keys: async () => [...store.keys()] },
    token: async () => ({ user: 'u1', token: JWT }),
    emit: (e) => events.push(e),
    timeoutMs: 200,
  });
  const get = async (q: string) => (await (await offline.handle(new Request(`${BASE}/${q}`, { headers: AUTH }))).json()) as Record<string, unknown>[];
  const write = (method: string, q: string, body?: object) =>
    offline.handle(new Request(`${BASE}/${q}`, { method, headers: { ...AUTH, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }));
  return { offline, server, calls, events, net, get, write, store };
}

test('Ohne Netz: letzter Stand aus dem Spiegel, mit Filter', async () => {
  const s = setup();
  assert.equal((await s.get('reminders?select=*&archived_at=is.null')).length, 1);
  s.net.up = false;
  const rows = await s.get('reminders?select=*&archived_at=is.null&order=created_at');
  assert.deepEqual(rows.map((r) => r.want), ['Yoga']);
  assert.equal((await s.get('reminders?select=*&want=eq.Laufen')).length, 0);
});

test('Ohne Netz eingetragen: sofort sichtbar, später mit derselben id gesendet, nichts doppelt', async () => {
  const s = setup();
  await s.get('reminders?select=*');
  s.net.up = false;
  const res = await s.write('POST', 'reminders', { want: 'Laufen' });
  assert.equal(res.status, 201);
  assert.deepEqual((await s.get('reminders?select=*')).map((r) => r.want).sort(), ['Laufen', 'Yoga']);
  assert.equal(await s.offline.pending('u1'), 1);
  const queuedId = JSON.parse(s.calls.find((c) => c.method === 'POST')!.body!).id;
  assert.match(queuedId, /^[0-9a-f]{8}-[0-9a-f]{4}-4/);
  s.net.up = true;
  await s.offline.flush('u1');
  assert.equal(await s.offline.pending('u1'), 0);
  assert.deepEqual(s.server.get('reminders')!.filter((r) => r.want === 'Laufen').map((r) => r.id), [queuedId]);
  assert.ok(s.events.some((e) => e.type === 'synced'));
  // Antwort ging verloren, die Zeile steht schon: 23505 zählt als angekommen
  s.net.up = false;
  await s.write('POST', 'reminder_done', { reminder_id: 'a' });
  s.net.up = true;
  const done = JSON.parse(s.calls.filter((c) => c.method === 'POST').pop()!.body!);
  s.server.get('reminder_done')!.push({ ...done });
  await s.offline.flush('u1');
  assert.equal(s.server.get('reminder_done')!.length, 1);
  assert.ok(!s.events.some((e) => e.type === 'rejected'));
});

test('Server lehnt Nachgesendetes ab: Person erfährt es, Warteschlange läuft weiter', async () => {
  const s = setup();
  await s.get('reminders?select=*');
  s.net.up = false;
  await s.write('POST', 'reminders', { want: 'x'.repeat(80) });
  s.net.up = true;
  s.net.reject = { status: 400, body: { code: '23514', message: 'check' } };
  await s.offline.flush('u1');
  assert.equal(await s.offline.pending('u1'), 0);
  const e = s.events.find((x) => x.type === 'rejected');
  assert.ok(e && e.type === 'rejected' && e.label.startsWith('xxx'));
});

test('Auf zwei Geräten geändert: nichts überschrieben, die Person wählt', async () => {
  const s = setup();
  await s.get('reminders?select=*');
  s.net.up = false;
  await s.write('PATCH', 'reminders?id=eq.a', { want: 'Yoga am Morgen' });
  assert.equal((await s.get('reminders?select=*&id=eq.a'))[0].want, 'Yoga am Morgen');
  // Inzwischen auf dem anderen Gerät
  s.server.get('reminders')![0].want = 'Pilates';
  s.net.up = true;
  await s.offline.flush('u1');
  assert.equal(s.server.get('reminders')![0].want, 'Pilates');
  const c = s.events.find((x) => x.type === 'conflict');
  assert.ok(c && c.type === 'conflict' && c.label === 'Yoga am Morgen');
  await c.keepMine();
  assert.equal(s.server.get('reminders')![0].want, 'Yoga am Morgen');
});

test('Ohne Änderung anderswo: Änderung geht durch, gleiche Uhrzeit in anderer Schreibweise zählt nicht als Konflikt', async () => {
  const s = setup();
  await s.get('reminders?select=*');
  s.net.up = false;
  await s.write('PATCH', 'reminders?id=eq.a', { at_time: '09:00' });
  s.server.get('reminders')![0].at_time = '09:00:00';
  s.net.up = true;
  await s.offline.flush('u1');
  assert.ok(!s.events.some((e) => e.type === 'conflict'));
  assert.equal(await s.offline.pending('u1'), 0);
});

test('Anderswo gelöscht: Spiegel folgt dem Server; Schlüssel werden mitgefragt', async () => {
  const s = setup();
  await s.get('reminders?select=want');
  assert.equal(new URL(s.calls[0].url).searchParams.get('select'), 'want,id');
  s.server.set('reminders', []);
  await s.get('reminders?select=*');
  s.net.up = false;
  assert.equal((await s.get('reminders?select=*')).length, 0);
});

test('Wartet etwas, liest auch online der Spiegel, bis es angekommen ist', async () => {
  const s = setup();
  await s.get('reminders?select=*');
  s.net.up = false;
  await s.write('POST', 'reminders', { want: 'Lesen' });
  s.net.up = true;
  // Lesen sendet zuerst nach
  const rows = await s.get('reminders?select=*');
  assert.deepEqual(rows.map((r) => r.want).sort(), ['Lesen', 'Yoga']);
  assert.equal(await s.offline.pending('u1'), 0);
});

test('Abmelden löscht Spiegel und Warteschlange dieser Person', async () => {
  const s = setup();
  await s.get('reminders?select=*');
  s.net.up = false;
  await s.write('POST', 'reminders', { want: 'Privat' });
  await new Promise((r) => setTimeout(r, 450));
  assert.ok([...s.store.keys()].some((k) => k.startsWith('offline:u1:')));
  await s.offline.clear('u1');
  assert.equal([...s.store.keys()].filter((k) => k.startsWith('offline:u1:')).length, 0);
});

test('Hilfen: JWT, Wiederholen, Vergleich, UUID', () => {
  assert.equal(userOfAuth(`Bearer ${JWT}`), 'u1');
  assert.equal(userOfAuth(`Bearer ${b64({})}.${b64({ role: 'anon' })}.x`), null);
  assert.ok(retryable(503) && retryable(0) && retryable(401, 'PGRST301'));
  assert.ok(!retryable(400) && !retryable(403) && !retryable(409));
  assert.ok(sameValue('08:00', '08:00:00') && sameValue('2026-12-29T10:00:00Z', '2026-12-29T10:00:00+00:00'));
  assert.ok(!sameValue('a', 'b'));
  assert.match(uuid4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('Ohne Netz und ohne Stand: gleich „kein Netz“ (504), ohne die Wiederholungen von supabase-js', async () => {
  const s = setup();
  s.net.up = false;
  const res = await s.offline.handle(new Request(`${BASE}/reminder_stacks?select=*`, { headers: AUTH }));
  assert.equal(res.status, 504);
  assert.match(((await res.json()) as { message: string }).message, /Network/);
});

test('Zahl der Wartenden wird gemeldet, auch nach dem Senden', async () => {
  const s = setup();
  await s.get('reminders?select=*');
  s.net.up = false;
  await s.write('POST', 'reminders', { want: 'Lesen' });
  s.net.up = true;
  await s.offline.flush('u1');
  const counts = s.events.filter((e) => e.type === 'pending').map((e) => (e as { pending: number }).pending);
  assert.deepEqual(counts, [1, 0]);
});
