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
    if (url.pathname.startsWith('/storage/') || url.pathname.startsWith('/functions/')) return new Response('{}', { status: 200 });
    if (req.method === 'POST' && url.pathname.endsWith('/rpc/save_group_entry')) return new Response(JSON.stringify('srv-neu'), { status: 200 });
    if (req.method === 'POST' && url.pathname.includes('/rpc/')) return new Response('null', { status: 200 });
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
  const files = new Map<string, Uint8Array>();
  const offline = new Offline({
    fetch,
    files: {
      put: async (n, b) => (files.set(n, b), `file:///doc/${n}.jpg`),
      get: async (n) => files.get(n) ?? null,
      uri: async (n) => (files.has(n) ? `file:///doc/${n}.jpg` : null),
      remove: async (n) => void files.delete(n),
      removeAll: async (p) => [...files.keys()].filter((k) => k.startsWith(p)).forEach((k) => files.delete(k)),
    },
    storage: { get: async (k) => store.get(k) ?? null, set: async (k, v) => void store.set(k, v), remove: async (k) => void store.delete(k), keys: async () => [...store.keys()] },
    token: async () => ({ user: 'u1', token: JWT }),
    emit: (e) => events.push(e),
    timeoutMs: 200,
  });
  const get = async (q: string) => (await (await offline.handle(new Request(`${BASE}/${q}`, { headers: AUTH }))).json()) as Record<string, unknown>[];
  const write = (method: string, q: string, body?: object) =>
    offline.handle(new Request(`${BASE}/${q}`, { method, headers: { ...AUTH, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }));
  return { offline, server, calls, events, net, get, write, store, files };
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

test('Nachricht ohne Netz: sofort im Verlauf, Absender ist man selbst', async () => {
  const s = setup();
  s.server.set('messages', []);
  await s.get('messages?select=*&order=created_at.desc&limit=500');
  s.net.up = false;
  const res = await s.offline.handle(
    new Request(`${BASE}/messages?select=*`, { method: 'POST', headers: { ...AUTH, 'content-type': 'application/json', prefer: 'return=representation', accept: 'application/vnd.pgrst.object+json' }, body: JSON.stringify({ recipient_id: 'u2', body: 'Bis gleich' }) }),
  );
  const row = (await res.json()) as Record<string, unknown>;
  assert.equal(row.sender_id, 'u1');
  assert.equal(row.body, 'Bis gleich');
  assert.ok(row.created_at && row.id);
  assert.equal((await s.get('messages?select=*&or=(and(sender_id.eq.u1,recipient_id.eq.u2))')).length, 1);
});

test('Gemeinsamer Kalender ohne Netz: Antwort wartet, gespeicherte Antwort zeigt sie schon', async () => {
  const s = setup();
  s.server.set('group_entries', [{ id: 'g1', want: 'Putzen', group_entry_people: [], group_entry_done: [] }]);
  const q = 'group_entries?select=id,want,group_entry_people(user_id,answer),group_entry_done(day)';
  await s.get(q);
  s.net.up = false;
  const rpc = (name: string, args: object) =>
    s.offline.handle(new Request(`${BASE}/rpc/${name}`, { method: 'POST', headers: { ...AUTH, 'content-type': 'application/json' }, body: JSON.stringify(args) }));
  assert.equal((await rpc('answer_group_entry', { p_id: 'g1', p_answer: 'yes' })).status, 200);
  await rpc('set_group_entry_done', { p_id: 'g1', p_day: '2026-12-29', p_done: true });
  const [entry] = await s.get(q);
  assert.deepEqual((entry.group_entry_people as { answer: string }[]).map((p) => p.answer), ['yes']);
  assert.deepEqual((entry.group_entry_done as { day: string }[]).map((d) => d.day), ['2026-12-29']);
  assert.equal(await s.offline.pending('u1'), 2);
  // Neu anlegen: vorläufige id, gleich sichtbar; der Haken daran wartet auf die echte id
  const temp = (await (await rpc('save_group_entry', { p_id: null, p_group: 'gr', p_entry: { want: 'Neu' } })).json()) as string;
  assert.ok((await s.get(q)).some((r) => r.id === temp && r.want === 'Neu'));
  await rpc('answer_group_entry', { p_id: temp, p_answer: 'no' });
  s.net.up = true;
  s.server.set('save_group_entry', []);
  await s.offline.flush('u1');
  assert.equal(await s.offline.pending('u1'), 0);
  const sent = s.calls.filter((c) => c.url.includes('/rpc/') && c.method === 'POST').slice(-4);
  assert.deepEqual(sent.map((c) => new URL(c.url).pathname.split('/').pop()), ['answer_group_entry', 'set_group_entry_done', 'save_group_entry', 'answer_group_entry']);
  assert.equal(JSON.parse(sent[3].body!).p_id, 'srv-neu');
});

test('Anlegen kam vielleicht schon an: vor dem Nachsenden nachsehen, nichts doppelt', async () => {
  const s = setup();
  s.server.set('group_entries', [{ id: 'g1', want: 'Putzen', group_entry_people: [], group_entry_done: [] }]);
  await s.get('group_entries?select=id,want,group_entry_people(user_id)');
  s.net.up = false;
  const res = await s.offline.handle(new Request(`${BASE}/rpc/save_group_entry`, { method: 'POST', headers: { ...AUTH, 'content-type': 'application/json' }, body: JSON.stringify({ p_id: null, p_group: 'gr', p_entry: { want: 'Neu' } }) }));
  const temp = (await res.json()) as string;
  // So, als wäre die Antwort unterwegs verloren gegangen: Die Zeile steht schon
  const queued = JSON.parse(s.store.get('offline:u1:queue')!) as { tried?: boolean }[];
  assert.equal(queued.length, 1);
  (s.offline as unknown as { spaces: Map<string, Promise<{ queue: { tried?: boolean }[] }>> }).spaces.get('u1')!.then((sp) => (sp.queue[0].tried = true));
  await new Promise((r) => setTimeout(r, 0));
  s.server.get('group_entries')!.push({ id: 'g-da', want: 'Neu', group_id: 'gr', created_by: 'u1', created_at: new Date().toISOString() });
  s.net.up = true;
  await s.offline.flush('u1');
  assert.ok(!s.calls.some((c) => c.method === 'POST' && c.url.endsWith('/rpc/save_group_entry') && s.net.up && c !== s.calls.find((x) => x.url.endsWith('/rpc/save_group_entry'))));
  assert.equal(s.calls.filter((c) => c.method === 'POST' && c.url.endsWith('/rpc/save_group_entry')).length, 1, 'nur der erste Versuch ohne Netz');
  assert.ok(temp);
});

test('Post mit Foto ohne Netz: Foto wartet auf dem Gerät, geht vor dem Post hoch, Weiterposten danach', async () => {
  const s = setup();
  s.net.up = false;
  const STORAGE = 'https://x.supabase.co/storage/v1/object/photos/u1/abc.jpg';
  const up = await s.offline.handle(
    new Request(STORAGE, { method: 'POST', headers: { ...AUTH, 'content-type': 'image/jpeg', 'x-upsert': 'false' }, body: new Uint8Array([1, 2, 3]) }),
  );
  assert.equal(up.status, 200);
  assert.equal(((await up.json()) as { Key: string }).Key, 'photos/u1/abc.jpg');
  assert.equal(s.offline.localFile('u1/abc.jpg')?.startsWith('file:///doc/u1_'), true);
  const res = await s.offline.handle(
    new Request(`${BASE}/challenges?select=*,comments(*)`, {
      method: 'POST',
      headers: { ...AUTH, 'content-type': 'application/json', prefer: 'return=representation', accept: 'application/vnd.pgrst.object+json' },
      body: JSON.stringify({ author_id: 'u1', title: 'Bank streichen', body: 'Wer hilft?', image_path: 'u1/abc.jpg' }),
    }),
  );
  assert.equal(res.status, 201);
  const row = (await res.json()) as Record<string, unknown>;
  assert.equal(row.title, 'Bank streichen');
  assert.equal(row.status, 'open');
  assert.deepEqual(row.comments, []);
  assert.match(String(row.id), /^[0-9a-f-]{36}$/);
  const fn = await s.offline.handle(
    new Request('https://x.supabase.co/functions/v1/weiterposten', { method: 'POST', headers: { ...AUTH, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'post', challengeId: row.id }) }),
  );
  assert.deepEqual(await fn.json(), { results: {} });
  assert.equal(await s.offline.pending('u1'), 3);
  // Lesen des Feeds ohne Netz: „kein Netz“ wie bisher (den letzten Stand hält KiezCoins selbst)
  assert.equal((await s.offline.handle(new Request(`${BASE}/challenges?select=*`, { headers: AUTH }))).status, 504);
  s.net.up = true;
  const before = s.calls.length;
  await s.offline.flush('u1');
  const sent = s.calls.slice(before).filter((c) => c.method === 'POST').map((c) => new URL(c.url).pathname);
  assert.deepEqual(sent, ['/storage/v1/object/photos/u1/abc.jpg', '/rest/v1/challenges', '/functions/v1/weiterposten']);
  assert.equal(JSON.parse(s.calls.find((c) => c.method === 'POST' && new URL(c.url).pathname.endsWith('/challenges'))!.body!).id, row.id);
  assert.equal(await s.offline.pending('u1'), 0);
  assert.equal(s.files.size, 0);
  assert.equal(s.offline.localFile('u1/abc.jpg'), undefined);
});

test('Post mit Coins, Rätsel oder als Entwurf wartet nicht: ohne Netz Fehler wie bisher', async () => {
  const s = setup();
  s.net.up = false;
  for (const body of [{ title: 'a', bounty_amount: 5 }, { title: 'b', riddle_question: 'x' }, { title: 'c', status: 'draft' }, { title: 'd', edensteine: 2 }]) {
    await assert.rejects(s.write('POST', 'challenges', body));
  }
  assert.equal(await s.offline.pending('u1'), 0);
});

test('Foto schon oben (Antwort ging verloren): zählt als hochgeladen; Abmelden löscht wartende Fotos', async () => {
  const s = setup();
  s.net.up = false;
  const req = () => new Request('https://x.supabase.co/storage/v1/object/photos-private/u1/p_x.jpg', { method: 'POST', headers: { ...AUTH, 'content-type': 'image/jpeg' }, body: new Uint8Array([9]) });
  await s.offline.handle(req());
  s.net.up = true;
  s.net.reject = { status: 400, body: { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' } };
  await s.offline.flush('u1');
  assert.equal(await s.offline.pending('u1'), 0);
  assert.ok(!s.events.some((e) => e.type === 'rejected'));
  s.net.reject = null;
  s.net.up = false;
  await s.offline.handle(req());
  assert.equal(s.files.size, 1);
  await s.offline.clear('u1');
  assert.equal(s.files.size, 0);
  assert.equal(s.offline.localFile('u1/p_x.jpg'), undefined);
});

test('Gespeicherte Antworten liegen je Antwort unter eigenem Schlüssel und überleben einen Neustart', async () => {
  const s = setup();
  s.server.set('group_entries', [{ id: 'g1', want: 'Grillen' }]);
  await s.get('group_entries?select=*,groups(name)');
  await new Promise((r) => setTimeout(r, 450));
  assert.ok([...s.store.keys()].some((k) => k.startsWith('offline:u1:a:')));
  const index = JSON.parse(s.store.get('offline:u1:fn')!);
  assert.ok(Array.isArray(index) && index.length === 1);
  const again = new Offline({
    fetch: async () => {
      throw new TypeError('Network request failed');
    },
    storage: { get: async (k) => s.store.get(k) ?? null, set: async (k, v) => void s.store.set(k, v), remove: async (k) => void s.store.delete(k), keys: async () => [...s.store.keys()] },
    token: async () => ({ user: 'u1', token: JWT }),
    emit: () => undefined,
    timeoutMs: 200,
  });
  const rows = (await (await again.handle(new Request(`${BASE}/group_entries?select=*,groups(name)`, { headers: AUTH }))).json()) as { want: string }[];
  assert.deepEqual(rows.map((r) => r.want), ['Grillen']);
});

test('Herz und Kommentar ohne Netz: warten und gehen der Reihe nach raus, „Gelöst!“ wartet nicht', async () => {
  const s = setup();
  s.net.up = false;
  assert.equal((await s.write('POST', 'likes', { challenge_id: 'c1' })).status, 201);
  assert.equal((await s.write('DELETE', 'comment_likes?comment_id=eq.m1&user_id=eq.u1')).status, 204);
  assert.equal((await s.write('POST', 'comments', { challenge_id: 'c1', body: 'Bin dabei!' })).status, 201);
  await assert.rejects(s.write('POST', 'comments', { challenge_id: 'c1', body: 'Gelöst!', riddle_solved: true }));
  assert.equal(await s.offline.pending('u1'), 3);
  s.net.up = true;
  const before = s.calls.length;
  await s.offline.flush('u1');
  assert.deepEqual(
    s.calls.slice(before).map((c) => `${c.method} ${new URL(c.url).pathname.split('/').pop()}`),
    ['POST likes', 'DELETE comment_likes', 'POST comments'],
  );
  const like = JSON.parse(s.calls.slice(before)[0].body!);
  assert.equal(like.id, undefined);
  assert.match(JSON.parse(s.calls.slice(before)[2].body!).id, /^[0-9a-f-]{36}$/);
  assert.equal(await s.offline.pending('u1'), 0);
});

test('Einstellung ohne Netz: im Spiegel sofort, später mit Vergleich gesendet', async () => {
  const s = setup();
  s.server.set('profile_settings', [{ user_id: 'u1', push: true, suggest_times: true }]);
  await s.get('profile_settings?select=*&user_id=eq.u1');
  s.net.up = false;
  await s.write('PATCH', 'profile_settings?user_id=eq.u1', { suggest_times: false });
  assert.equal((await s.get('profile_settings?select=suggest_times&user_id=eq.u1'))[0].suggest_times, false);
  s.net.up = true;
  await s.offline.flush('u1');
  assert.equal(await s.offline.pending('u1'), 0);
  assert.ok(s.calls.some((c) => c.method === 'PATCH' && c.url.includes('profile_settings')));
});

test('Gelesen markieren und Zeitzone warten nicht: keine Änderung, die die Person nicht gemacht hat', async () => {
  const s = setup();
  s.server.set('messages', []);
  s.server.set('profile_settings', [{ user_id: 'u1', time_zone: null }]);
  await s.get('messages?select=*');
  await s.get('profile_settings?select=*&user_id=eq.u1');
  s.net.up = false;
  await assert.rejects(s.write('PATCH', 'messages?sender_id=eq.u2&recipient_id=eq.u1', { read_at: '2026-12-29T20:00:00Z' }));
  await assert.rejects(s.write('PATCH', 'profile_settings?user_id=eq.u1', { time_zone: 'Europe/Berlin' }));
  assert.equal(await s.offline.pending('u1'), 0);
  await s.write('PATCH', 'profile_settings?user_id=eq.u1', { suggest_times: false });
  assert.equal(await s.offline.pending('u1'), 1);
});
