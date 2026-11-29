import assert from 'node:assert/strict';
import { test } from 'node:test';

import { authenticateHeader, handleRpc, parsePostInput, protectedResource, toolText, TOOLS } from '../supabase/functions/ki/mcp';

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
  assert.deepEqual(names, ['list_platforms', 'create_post']);
  assert.equal(res.result.tools[0].annotations.readOnlyHint, true);
  assert.equal(res.result.tools[1].annotations.readOnlyHint, false);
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

test('create_post: Beim Weiterposten ohne Beschreibung gilt der Anfang des Textes', () => {
  const long = 'Wort '.repeat(200);
  const input = parsePostInput({ text: long, weiterposten: ['bluesky', 'bluesky', 'mastodon'] });
  assert.ok(!('error' in input));
  assert.deepEqual(input.platforms, ['bluesky', 'mastodon']);
  assert.ok(input.body.length <= 500 && input.body.endsWith('…'));
  const own = parsePostInput({ text: long, beschreibung: 'Kurz', weiterposten: ['bluesky'] });
  assert.ok(!('error' in own) && own.body === 'Kurz');
});

test('Metadaten der Ressource zeigen auf Supabase Auth', () => {
  const meta = protectedResource('https://x.supabase.co/functions/v1/ki', 'https://x.supabase.co');
  assert.deepEqual(meta.authorization_servers, ['https://x.supabase.co/auth/v1']);
  assert.equal(authenticateHeader('https://m'), 'Bearer resource_metadata="https://m"');
});
