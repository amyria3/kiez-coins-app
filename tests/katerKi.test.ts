import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  berlinDayStart,
  changesRoutine,
  HISTORY_MAX,
  katerTools,
  MESSAGE_MAX,
  nowLine,
  parseHistory,
  toolResult,
} from '../supabase/functions/kater/regeln';

test('Verlauf: endet bei der Person, gleiche Sprecher zusammen, Kater am Anfang fällt weg', () => {
  assert.deepEqual(
    parseHistory({
      verlauf: [
        { von: 'kater', text: 'Hallo' },
        { von: 'ich', text: 'Schieb Klavier' },
        { von: 'ich', text: 'auf morgen' },
        { von: 'kater', text: 'Erledigt.' },
        { von: 'ich', text: ' Danke ' },
      ],
    }),
    [
      { role: 'user', content: 'Schieb Klavier\n\nauf morgen' },
      { role: 'assistant', content: 'Erledigt.' },
      { role: 'user', content: 'Danke' },
    ],
  );
});

test('Verlauf ohne eigene letzte Nachricht oder kaputt: null', () => {
  assert.equal(parseHistory({ verlauf: [{ von: 'ich', text: 'a' }, { von: 'kater', text: 'b' }] }), null);
  assert.equal(parseHistory({ verlauf: [{ von: 'ich', text: '   ' }] }), null);
  assert.equal(parseHistory({}), null);
  assert.equal(parseHistory(null), null);
  assert.equal(parseHistory({ verlauf: [{ von: 'system', text: 'x' }] }), null);
});

test('Verlauf: höchstens die letzten Nachrichten, jede gekürzt', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ von: i % 2 ? 'kater' : 'ich', text: `n${i}` }));
  many.push({ von: 'ich', text: 'x'.repeat(MESSAGE_MAX + 50) });
  const turns = parseHistory({ verlauf: many })!;
  assert.ok(turns.length <= HISTORY_MAX);
  assert.equal(turns[turns.length - 1].content.length, MESSAGE_MAX);
});

test('Berliner Tagesbeginn im Winter und im Sommer', () => {
  assert.equal(berlinDayStart(new Date('2026-12-22T12:31:00Z')).toISOString(), '2026-12-21T23:00:00.000Z');
  assert.equal(berlinDayStart(new Date('2026-12-21T23:30:00Z')).toISOString(), '2026-12-21T23:00:00.000Z');
  assert.equal(berlinDayStart(new Date('2026-07-01T05:00:00Z')).toISOString(), '2026-06-30T22:00:00.000Z');
});

test('Zeile mit Tag und Uhrzeit in Berliner Zeit', () => {
  assert.equal(nowLine(new Date('2026-12-22T12:31:00Z')), 'Heute ist Dienstag, der 22.12.2026, 13:31 Uhr Berliner Zeit.');
});

test('nur die erlaubten Werkzeuge, in der Form der Claude-API', () => {
  const tools = katerTools([
    { name: 'list_todos', description: 'Liste', inputSchema: { type: 'object', properties: {} } },
    { name: 'delete_todo', description: 'Löschen', inputSchema: { type: 'object' } },
    { name: 'create_post', description: 'Post' },
    { name: 'check_todo' },
  ]);
  assert.deepEqual(tools.map((t) => t.name), ['list_todos', 'check_todo']);
  assert.deepEqual(tools[0], { name: 'list_todos', description: 'Liste', input_schema: { type: 'object', properties: {} } });
  assert.deepEqual(katerTools(undefined), []);
  assert.equal(changesRoutine('edit_todo'), true);
  assert.equal(changesRoutine('list_todos'), false);
});

test('Ergebnis der KI-Schnittstelle als Text', () => {
  assert.deepEqual(toolResult({ result: { content: [{ type: 'text', text: 'Klavier steht morgen drin.' }] } }), {
    text: 'Klavier steht morgen drin.',
    isError: false,
  });
  assert.deepEqual(toolResult({ result: { content: [{ type: 'text', text: 'Gibt es nicht' }], isError: true } }), {
    text: 'Gibt es nicht',
    isError: true,
  });
  assert.deepEqual(toolResult({ error: { code: -32602, message: 'Unknown tool: x' } }), { text: 'Unknown tool: x', isError: true });
});
