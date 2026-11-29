import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  authenticateHeader,
  handleRpc,
  parseCrosspostInput,
  parseListCount,
  parsePostInput,
  postPreview,
  protectedResource,
  toolText,
  TOOLS,
} from '../supabase/functions/ki/mcp';

test('initialize nennt die erfragte Version, wenn bekannt', async () => {
  const res = (await handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, {})) as {
    result: { protocolVersion: string; capabilities: { tools: object } };
  };
  assert.equal(res.result.protocolVersion, '2025-06-18');
  assert.ok(res.result.capabilities.tools);
});

test('initialize mit unbekannter Version antwortet mit der neuesten', async () => {
  const res = (await handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, {})) as {
    result: { protocolVersion: string };
  };
  assert.equal(res.result.protocolVersion, '2025-11-25');
});

test('Benachrichtigungen bekommen keine Antwort', async () => {
  assert.equal(await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, {}), null);
});

test('tools/list liefert die Werkzeuge, lesende mit readOnlyHint', async () => {
  const res = (await handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, {})) as { result: { tools: typeof TOOLS } };
  const names = res.result.tools.map((t) => t.name);
  assert.deepEqual(names, ['list_platforms', 'create_post', 'list_posts', 'crosspost_post']);
  const readOnly = Object.fromEntries(res.result.tools.map((t) => [t.name, t.annotations.readOnlyHint]));
  assert.deepEqual(readOnly, { list_platforms: true, create_post: false, list_posts: true, crosspost_post: false });
});

test('tools/call ruft das Werkzeug, Fehler werden zu isError', async () => {
  const ok = (await handleRpc(
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'x', arguments: { a: 1 } } },
    { x: async (args) => toolText(`a=${args.a}`) },
  )) as { result: { content: { text: string }[] } };
  assert.equal(ok.result.content[0].text, 'a=1');
  const bad = (await handleRpc(
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'x' } },
    { x: async () => { throw new Error('kaputt'); } },
  )) as { result: { isError: boolean } };
  assert.equal(bad.result.isError, true);
  const unknown = (await handleRpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'y' } }, {})) as { error: { code: number } };
  assert.equal(unknown.error.code, -32602);
});

test('Unbekannte Methode und kaputte Nachricht', async () => {
  const res = (await handleRpc({ jsonrpc: '2.0', id: 6, method: 'resources/list' }, {})) as { error: { code: number } };
  assert.equal(res.error.code, -32601);
  const broken = (await handleRpc({ id: 7 }, {})) as { error: { code: number } };
  assert.equal(broken.error.code, -32600);
});

test('create_post: Text ist Pflicht, Grenzen wie in der Datenbank', () => {
  assert.ok('error' in parsePostInput({}));
  assert.ok('error' in parsePostInput({ text: 'x', titel: 'a'.repeat(61) }));
  assert.ok('error' in parsePostInput({ text: 'x', beschreibung: 'a'.repeat(501) }));
  assert.ok('error' in parsePostInput({ text: 'x', weiterposten: ['myspace'] }));
});

test('create_post: Entwurf geht nicht weiter', () => {
  assert.ok('error' in parsePostInput({ text: 'x', entwurf: true, weiterposten: ['bluesky'] }));
  const draft = parsePostInput({ text: 'x', entwurf: true });
  assert.ok(!('error' in draft) && draft.draft && draft.body === '');
});

test('create_post: Beschreibung nur, wenn angegeben, auch beim Weiterposten', () => {
  const input = parsePostInput({ text: 'Wort '.repeat(200), weiterposten: ['bluesky', 'bluesky', 'mastodon'] });
  assert.ok(!('error' in input));
  assert.deepEqual(input.platforms, ['bluesky', 'mastodon']);
  assert.equal(input.body, '');
  const own = parsePostInput({ text: 'x', beschreibung: 'Kurz', weiterposten: ['bluesky'] });
  assert.ok(!('error' in own) && own.body === 'Kurz');
});

test('Metadaten der Ressource zeigen auf Supabase Auth', () => {
  const meta = protectedResource('https://x.supabase.co/functions/v1/ki', 'https://x.supabase.co');
  assert.deepEqual(meta.authorization_servers, ['https://x.supabase.co/auth/v1']);
  assert.equal(authenticateHeader('https://m'), 'Bearer resource_metadata="https://m"');
});

test('crosspost_post: ID auch als Link, Plattform ist Pflicht', () => {
  const id = '8aeba417-f2e5-40a9-bdda-b91d1b5041c3';
  assert.deepEqual(parseCrosspostInput({ post_id: id, weiterposten: ['mastodon', 'mastodon'] }), { id, platforms: ['mastodon'] });
  assert.deepEqual(parseCrosspostInput({ post_id: `https://app.kiezcoins.de/challenge/${id.toUpperCase()}?x=1`, weiterposten: ['bluesky'] }), {
    id,
    platforms: ['bluesky'],
  });
  assert.ok('error' in parseCrosspostInput({ post_id: 'abc', weiterposten: ['bluesky'] }));
  assert.ok('error' in parseCrosspostInput({ post_id: id, weiterposten: [] }));
  assert.ok('error' in parseCrosspostInput({ post_id: id, weiterposten: ['myspace'] }));
});

test('list_posts: Anzahl zwischen 1 und 20, Standard 10', () => {
  assert.equal(parseListCount(undefined), 10);
  assert.equal(parseListCount(0), 1);
  assert.equal(parseListCount(99), 20);
  assert.equal(parseListCount(3.7), 3);
});

test('list_posts: Vorschau aus Beschreibung, sonst Text-Blatt, höchstens 120 Zeichen', () => {
  assert.equal(postPreview('Eigene', ['Blatt']), 'Eigene');
  assert.equal(postPreview('', ['  Blatt  ']), 'Blatt');
  assert.equal(postPreview(null, []), '');
  assert.ok(postPreview('', ['x'.repeat(900)]).length <= 120);
});
