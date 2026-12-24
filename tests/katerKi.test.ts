import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  berlinDayStart,
  changesRoutine,
  gedaechtnis,
  GEDAECHTNIS_POSTS,
  GEDAECHTNIS_ZEICHEN,
  gespraechSystem,
  ERZAEHL,
  KANON,
  postText,
  musterAus,
  MUSTER_MAX,
  parseModus,
  ohneSmiley,
  grussErlaubt,
  ohneGruss,
  parseSagen,
  SAGEN_TOOL,
  smileyErlaubt,
  HISTORY_MAX,
  katerTools,
  MESSAGE_MAX,
  nowLine,
  draussenLine,
  jahreszeit,
  wetterWort,
  parseHistory,
  toolResult,
  GESICHT,
  guthabenLeer,
  apiFehler,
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

test('Modus: nur „gespraech“ schaltet um, alles andere ist der Helfer', () => {
  assert.equal(parseModus({ modus: 'gespraech' }), 'gespraech');
  assert.equal(parseModus({ modus: 'helfer' }), 'helfer');
  assert.equal(parseModus({ modus: 'admin' }), 'helfer');
  assert.equal(parseModus(null), 'helfer');
});

test('Muster: beide Listen der Spruchdatei, Text allein oder mit Aktion, ohne Doppelte und Leere', () => {
  assert.deepEqual(
    musterAus({ _hinweis: 'x', hallo: ['Ahoi!', { text: 'Na?', aktion: 'brille' }], sprueche: [{ text: 'Ahoi!' }, { text: ' ' }, 3] }),
    ['Ahoi!', 'Na?'],
  );
  assert.deepEqual(musterAus(null), []);
  const viele = { sprueche: Array.from({ length: MUSTER_MAX + 5 }, (_, i) => `Spruch ${i}`) };
  assert.equal(musterAus(viele).length, MUSTER_MAX);
});

test('Gespräch: Kanon zuerst, dann „Gesicht zeigen“, Muster dahinter', () => {
  assert.equal(gespraechSystem([]), `${KANON}\n\n${GESICHT}\n\n${ERZAEHL}`);
  assert.match(ERZAEHL, /\[Erzähl mir was\]/);
  assert.match(GESICHT, /\[Kamera\]/);
  assert.match(GESICHT, /Liege ich richtig oder falsch\?/);
  const s = gespraechSystem(['Love to get stuff done.']);
  assert.ok(s.startsWith(KANON));
  assert.ok(s.endsWith('- Love to get stuff done.'));
  assert.match(KANON, /Telefonseelsorge/);
});

test('sagen: Text mit gültiger Bewegung, unbekannte Bewegung fällt weg, ohne Text null', () => {
  assert.deepEqual(parseSagen({ text: ' Ahoi! ', aktion: 'winken' }), { text: 'Ahoi!', aktion: 'winken' });
  assert.deepEqual(parseSagen({ text: 'Hm.', aktion: 'tanzen' }), { text: 'Hm.' });
  assert.equal(parseSagen({ aktion: 'fegen' }), null);
  assert.equal(parseSagen(null), null);
  assert.deepEqual(SAGEN_TOOL.input_schema.required, ['text', 'aktion']);
});

test('Kater-Gedächtnis: nur öffentliche Posts, Rätsel ohne Lösung, neueste zuerst mit Datum', () => {
  const pub = { status: 'open', visibility: 'public', very_private: false, group_id: null };
  assert.equal(postText({ ...pub, body: '  Ahoi\n Kiez ' }), 'Ahoi Kiez');
  assert.equal(postText({ ...pub, status: 'draft', body: 'Entwurf' }), '');
  assert.equal(postText({ ...pub, status: 'deleted', body: 'weg' }), '');
  assert.equal(postText({ ...pub, visibility: 'private', body: 'privat' }), '');
  assert.equal(postText({ ...pub, very_private: true, body: 'sehr privat' }), '');
  assert.equal(postText({ ...pub, group_id: 'g', body: 'Gruppe' }), '');
  assert.equal(postText({ ...pub, pages: ['Blatt 1', 'Blatt 2'] }), 'Blatt 1 / Blatt 2');
  assert.equal(postText({ ...pub, body: 'Bild', riddle_question: 'Wer fegt?' }), 'Bild / Rätsel: Wer fegt?');
  assert.equal(postText({ ...pub, title: 'Gleich', body: 'Gleich' }), 'Gleich');
  assert.equal(postText({ ...pub, body: 'x'.repeat(5000) }).length, GEDAECHTNIS_ZEICHEN);

  assert.equal(gedaechtnis([]), '');
  assert.equal(gedaechtnis([{ ...pub, status: 'draft', body: 'Entwurf' }]), '');
  const g = gedaechtnis([
    { ...pub, body: 'Neu', created_at: '2026-12-22T17:50:01Z' },
    { ...pub, status: 'deleted', body: 'Gelöscht' },
    { ...pub, body: 'Alt', created_at: '2026-12-01T10:00:00Z' },
  ]);
  assert.match(g, /^Dein Gedächtnis/);
  assert.ok(g.includes('Hm, lass') && g.includes('nicht wie ein Protokoll'));
  assert.ok(g.includes('- 22. Dezember 2026: Neu'));
  assert.ok(g.indexOf('Neu') < g.indexOf('Alt'));
  assert.ok(!g.includes('Gelöscht'));
  const viele = Array.from({ length: GEDAECHTNIS_POSTS + 5 }, (_, i) => ({ ...pub, body: `Post ${i}` }));
  assert.equal(gedaechtnis(viele).split('\n').filter((l) => l.startsWith('- ')).length, GEDAECHTNIS_POSTS);
});

test('Smiley: höchstens in jeder dritten Antwort', () => {
  const ich = (content: string) => ({ role: 'user' as const, content });
  const kater = (content: string) => ({ role: 'assistant' as const, content });
  assert.equal(smileyErlaubt([ich('Ahoi')]), true);
  assert.equal(smileyErlaubt([ich('a'), kater('Ahoi :))'), ich('b')]), false);
  assert.equal(smileyErlaubt([ich('a'), kater('Ahoi :))'), ich('b'), kater('Kaffee.'), ich('c')]), false);
  assert.equal(smileyErlaubt([ich('a'), kater('Ahoi :))'), ich('b'), kater('Kaffee.'), ich('c'), kater('Gut.'), ich('d')]), true);
  assert.equal(ohneSmiley('Oder auch nicht :))'), 'Oder auch nicht.');
  assert.equal(ohneSmiley('Mehr verrate ich nicht, Landratte :))'), 'Mehr verrate ich nicht, Landratte.');
  assert.equal(ohneSmiley('Gut gemacht! :)'), 'Gut gemacht!');
  assert.equal(ohneSmiley('Nur Pfoten. :('), 'Nur Pfoten. :(');
});

test('Guthaben leer: Ausgabengrenze, Monatsobergrenze, Abrechnung; Ratenlimit und andere 400 nicht', () => {
  assert.equal(guthabenLeer({ status: 400, type: 'invalid_request_error', message: 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.' }), true);
  assert.equal(guthabenLeer({ status: 400, message: 'You have reached your specified workspace API usage limits.' }), true);
  assert.equal(guthabenLeer({ status: 400, message: 'Your credit balance is too low to access the Anthropic API.' }), true);
  assert.equal(guthabenLeer({ status: 429, type: 'rate_limit_error', code: 'enforced_spend_limit_reached' }), true);
  assert.equal(guthabenLeer({ status: 402, type: 'billing_error' }), true);
  assert.equal(guthabenLeer({ status: 429, type: 'rate_limit_error', code: 'ramp_limit_exceeded' }), false);
  assert.equal(guthabenLeer({ status: 400, message: 'messages: text content blocks must be non-empty' }), false);
  assert.equal(guthabenLeer({ status: 529 }), false);
});

test('Fehler des SDK: Status, Typ, Code und Text aus dem Körper', () => {
  const e = { status: 429, message: '429 {…}', error: { type: 'error', error: { type: 'rate_limit_error', message: 'You have reached your API usage limits', details: { error_code: 'enforced_spend_limit_reached' } } } };
  assert.deepEqual(apiFehler(e), { status: 429, type: 'rate_limit_error', code: 'enforced_spend_limit_reached', message: 'You have reached your API usage limits' });
  assert.equal(apiFehler(new Error('fetch failed')).status, undefined);
});

test('Gruß nicht in jeder Antwort (Maria, 2026-12-24)', () => {
  const v = (...k: string[]) => k.map((content, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content }));
  assert.equal(grussErlaubt(v('Hi')), true);
  assert.equal(grussErlaubt(v('Hi', 'Ahoi, Chefin! Dann halte ich die Stellung.', 'Ja genau')), false);
  assert.equal(grussErlaubt(v('Hi', 'Ahoi! Schön.', 'a', 'Der Hof ist gefegt.', 'b', 'Heute nicht.', 'c')), true);
  assert.equal(ohneGruss('Ahoi, Chefin! Dann bekommst Du den Kaffee.'), 'Dann bekommst Du den Kaffee.');
  assert.equal(ohneGruss('Moin. schön, dass Du da bist.'), 'Schön, dass Du da bist.');
  assert.equal(ohneGruss('Ahoi!'), 'Ahoi!');
  assert.equal(ohneGruss('Natürlich fege ich weiter.'), 'Natürlich fege ich weiter.');
});

test('Jahreszeit und Wetter: was draußen ist, nichts erfunden', () => {
  assert.equal(jahreszeit(new Date('2026-12-24T21:49:00Z')), 'Winter');
  assert.equal(jahreszeit(new Date('2027-04-10T12:00:00Z')), 'Frühling');
  assert.equal(jahreszeit(new Date('2027-07-10T12:00:00Z')), 'Sommer');
  assert.equal(jahreszeit(new Date('2027-10-10T12:00:00Z')), 'Herbst');
  assert.equal(wetterWort(3), 'bedeckt');
  assert.equal(wetterWort(73), 'Schnee');
  const nacht = draussenLine(new Date('2026-12-24T21:49:00Z'), {
    current: { temperature_2m: 1.6, weather_code: 3, is_day: 0, wind_speed_10m: 12 },
    daily: { sunrise: ['2026-12-24T08:11'], sunset: ['2026-12-24T16:01'] },
  });
  assert.equal(nacht, 'Jahreszeit: Winter. Draußen in Leipzig gerade: 2 °C, bedeckt, dunkel (Sonnenaufgang 08:11, Sonnenuntergang 16:01).');
  assert.equal(draussenLine(new Date('2026-12-24T21:49:00Z'), null), 'Jahreszeit: Winter. Das Wetter draußen kennst Du gerade nicht.');
  assert.match(KANON, /Ist es dunkel, scheint keine/);
});
