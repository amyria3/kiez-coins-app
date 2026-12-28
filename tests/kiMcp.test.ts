import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  authenticateHeader,
  coordsFromNominatim,
  BATCH_MAX,
  handleBatch,
  handleRpc,
  normalizeGuess,
  parseAudience,
  parseAfterInput,
  parseChallengeInput,
  parseEditInput,
  parseCrosspostInput,
  parseListCount,
  parseImageInput,
  parsePostInput,
  parsePublishInput,
  parseWhen,
  parseRiddleInput,
  parseSheetStyle,
  parseStickers,
  parseUncrosspostInput,
  parseDay,
  parseEventInput,
  parseTime,
  parseTodoEnd,
  parseTodoInput,
  parseWeekday,
  eventWhen,
  todoWhen,
  zonedToUtc,
  postAudience,
  postKind,
  postPreview,
  riddleStats,
  splitParts,
  safeImageUrl,
  looksTruncated,
  sniffImageType,
  protectedResource,
  toolText,
  TOOLS,
} from '../supabase/functions/ki/mcp';
import { flattenOnWhite, imageInfo, newPhotoPath, orientPixels } from '../supabase/functions/ki/bildkopf';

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
  assert.deepEqual(names, [
    'list_platforms',
    'list_audiences',
    'list_stickers',
    'create_post',
    'create_riddle',
    'create_challenge',
    'list_posts',
    'publish_draft',
    'unschedule_draft',
    'edit_post',
    'add_after',
    'crosspost_post',
    'delete_crosspost',
    'delete_post',
    'list_todos',
    'create_todo',
    'edit_todo',
    'check_todo',
    'delete_todo',
    'create_stack',
    'rename_stack',
    'delete_stack',
    'list_events',
    'create_event',
    'edit_event',
    'cancel_event',
    'delete_event',
  ]);
  const readOnly = res.result.tools.filter((t) => t.annotations.readOnlyHint).map((t) => t.name);
  assert.deepEqual(readOnly, ['list_platforms', 'list_audiences', 'list_stickers', 'list_posts', 'list_todos', 'list_events']);
  const destructive = res.result.tools.filter((t) => 'destructiveHint' in t.annotations && t.annotations.destructiveHint).map((t) => t.name);
  assert.deepEqual(destructive, ['delete_crosspost', 'delete_post', 'delete_todo', 'delete_stack', 'cancel_event', 'delete_event']);
  // Keine Coins über die Schnittstelle (Maria Arkadieff, 12.12.2026)
  assert.ok(!JSON.stringify(res.result.tools).match(/"(coins|betrag|bounty)/i));
  // Rätsel gehen nicht weiter: kein Feld dafür
  const riddle = res.result.tools.find((t) => t.name === 'create_riddle')!;
  assert.ok(!('weiterposten' in riddle.inputSchema.properties));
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

test('create_post: Text oder Bild ist Pflicht, Grenzen wie in der Datenbank', () => {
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
  assert.deepEqual(parseCrosspostInput({ post_id: id, weiterposten: ['mastodon', 'mastodon'] }), { id, platforms: ['mastodon'], look: undefined });
  assert.deepEqual(parseCrosspostInput({ post_id: `https://app.kiezcoins.de/challenge/${id.toUpperCase()}?x=1`, weiterposten: ['bluesky'] }), {
    id,
    platforms: ['bluesky'],
    look: undefined,
  });
  assert.deepEqual(parseCrosspostInput({ post_id: id, weiterposten: ['bluesky'], weiterposten_logo: false }), {
    id,
    platforms: ['bluesky'],
    look: { frame: true, watermark: false },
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

const PNG_1PX =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('create_post: mit Bild steht der Text unter dem Bild, höchstens 500 Zeichen', () => {
  const photo = parsePostInput({ bild_url: 'https://example.org/a.jpg', text: 'Unter dem Bild', weiterposten: ['bluesky'] });
  assert.ok(!('error' in photo));
  assert.deepEqual(photo.image, { url: 'https://example.org/a.jpg' });
  assert.equal(photo.body, 'Unter dem Bild');
  assert.deepEqual(photo.pages, []);
  const onlyPhoto = parsePostInput({ bild_base64: PNG_1PX });
  assert.ok(!('error' in onlyPhoto) && onlyPhoto.image && 'bytes' in onlyPhoto.image);
  assert.ok('error' in parsePostInput({ bild_url: 'https://example.org/a.jpg', text: 'x'.repeat(501) }));
  assert.ok('error' in parsePostInput({ bild_url: 'https://example.org/a.jpg', beschreibung: 'doppelt' }));
  assert.ok('error' in parsePostInput({ bild_url: 'https://example.org/a.jpg', bild_base64: PNG_1PX }));
});

test('Bild: nur öffentliche https-Adressen', () => {
  assert.ok(safeImageUrl('https://upload.wikimedia.org/a.png'));
  for (const bad of [
    'http://example.org/a.jpg',
    'https://localhost/a.jpg',
    'https://127.0.0.1/a.jpg',
    'https://[::1]/a.jpg',
    'https://2130706433/a.jpg',
    'https://0x7f000001/a.jpg',
    'https://intranet/a.jpg',
    'https://db.internal/a.jpg',
    'https://user:pw@example.org/a.jpg',
    'https://example.org:8443/a.jpg',
    'file:///etc/passwd',
    'kein link',
  ]) {
    assert.equal(safeImageUrl(bad), null, bad);
  }
  assert.ok('error' in (parseImageInput({ bild_url: 'http://example.org/a.jpg' }) as object));
  assert.equal(parseImageInput({}), null);
});

test('Bild: Base64 auch als data:-URL', () => {
  const plain = parseImageInput({ bild_base64: PNG_1PX }) as { bytes: Uint8Array };
  const data = parseImageInput({ bild_base64: `data:image/png;base64,${PNG_1PX}` }) as { bytes: Uint8Array };
  assert.deepEqual(plain.bytes, data.bytes);
  assert.equal(imageInfo(plain.bytes)?.format, 'png');
  assert.deepEqual(imageInfo(plain.bytes), { format: 'png', width: 1, height: 1, orientation: 1 });
  assert.ok('error' in (parseImageInput({ bild_base64: '%%%' }) as object));
});

test('Bild: genaue Meldung bei kaputtem Base64, URL-sicheres Base64 geht', () => {
  const bad = parseImageInput({ bild_base64: `${PNG_1PX.slice(0, 10)}*${PNG_1PX.slice(10)}` }) as { error: string };
  assert.match(bad.error, /an Stelle 11/);
  assert.match(bad.error, /Zeichen angekommen/);
  const short = parseImageInput({ bild_base64: `${PNG_1PX.replace(/=+$/, '')}A` }) as { error: string };
  // Länge mit Rest 1 geht nie auf
  if (`${PNG_1PX.replace(/=+$/, '')}A`.length % 4 === 1) assert.match(short.error, /Länge/);
  const urlSafe = parseImageInput({ bild_base64: PNG_1PX.replace(/\+/g, '-').replace(/\//g, '_') }) as { bytes: Uint8Array };
  assert.equal(imageInfo(urlSafe.bytes)?.format, 'png');
});

test('Bild: aus eigenem Post', () => {
  const id = '11111111-2222-3333-4444-555555555555';
  assert.deepEqual(parseImageInput({ bild_aus_post: id }), { post: id, nr: 1 });
  assert.deepEqual(parseImageInput({ bild_aus_post: `https://app.kiezcoins.de/challenge/${id}`, bild_nr: 3 }), { post: id, nr: 3 });
  assert.ok('error' in (parseImageInput({ bild_aus_post: 'quatsch' }) as object));
  assert.ok('error' in (parseImageInput({ bild_aus_post: id, bild_nr: 0 }) as object));
  assert.ok('error' in (parseImageInput({ bild_aus_post: id, bild_base64: PNG_1PX }) as object));
  const riddle = TOOLS.find((t) => t.name === 'create_riddle')!.inputSchema as unknown as { properties: Record<string, { properties?: object }> };
  assert.ok('bild_aus_post' in riddle.properties);
  assert.ok('bild_aus_post' in (riddle.properties.frage_bild.properties ?? {}));
});

test('Bild: Typ und abgeschnittenes Ende erkennen', () => {
  const png = (parseImageInput({ bild_base64: PNG_1PX }) as { bytes: Uint8Array }).bytes;
  assert.equal(sniffImageType(png), 'PNG');
  assert.equal(looksTruncated(png), false);
  assert.equal(looksTruncated(png.slice(0, png.length - 10)), true);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  assert.equal(sniffImageType(jpeg), 'JPEG');
  assert.equal(looksTruncated(jpeg), false);
  assert.equal(looksTruncated(jpeg.slice(0, 6)), true);
  assert.equal(sniffImageType(new Uint8Array([1, 2, 3])), 'unbekannt');
});

/** Kleinstes JPEG-Gerüst: SOI, optional APP1 mit EXIF-Drehung, SOF0 mit Größe, SOS */
function fakeJpeg(width: number, height: number, orientation?: number, little = false) {
  const u16 = (v: number) => (little ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const u32 = (v: number) => (little ? [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24] : [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255]);
  const app1: number[] = [];
  if (orientation) {
    const tiff = [...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8), ...u16(1), ...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0, ...u32(0)];
    const payload = [...'Exif'].map((c) => c.charCodeAt(0)).concat([0, 0], tiff);
    app1.push(0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload);
  }
  const sof = [0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0];
  return new Uint8Array([0xff, 0xd8, ...app1, ...sof, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

test('Bild: Größe und EXIF-Drehung aus dem JPEG-Kopf', () => {
  assert.deepEqual(imageInfo(fakeJpeg(4000, 3000)), { format: 'jpeg', width: 4000, height: 3000, orientation: 1 });
  assert.equal(imageInfo(fakeJpeg(40, 20, 6))?.orientation, 6);
  assert.equal(imageInfo(fakeJpeg(40, 20, 8, true))?.orientation, 8);
  assert.equal(imageInfo(new Uint8Array([0x47, 0x49, 0x46, 0x38])), null);
});

test('Bild: Drehung nach EXIF, Ecke oben links wandert richtig', () => {
  // 3 breit, 2 hoch: 1 2 3 / 4 5 6
  const src = new Uint32Array([1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...orientPixels(src, 3, 2, 1).data], [1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...orientPixels(src, 3, 2, 2).data], [3, 2, 1, 6, 5, 4]);
  assert.deepEqual([...orientPixels(src, 3, 2, 3).data], [6, 5, 4, 3, 2, 1]);
  assert.deepEqual([...orientPixels(src, 3, 2, 4).data], [4, 5, 6, 1, 2, 3]);
  // 90° im Uhrzeigersinn: 4 1 / 5 2 / 6 3
  const cw = orientPixels(src, 3, 2, 6);
  assert.deepEqual([cw.width, cw.height, ...cw.data], [2, 3, 4, 1, 5, 2, 6, 3]);
  // 90° gegen den Uhrzeigersinn: 3 6 / 2 5 / 1 4
  assert.deepEqual([...orientPixels(src, 3, 2, 8).data], [3, 6, 2, 5, 1, 4]);
  assert.deepEqual([...orientPixels(src, 3, 2, 5).data], [1, 4, 2, 5, 3, 6]);
  assert.deepEqual([...orientPixels(src, 3, 2, 7).data], [6, 3, 5, 2, 4, 1]);
});

test('Bild: Durchsicht wird Weiß', () => {
  const px = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 255, 255, 0, 0, 128]);
  flattenOnWhite(px);
  assert.deepEqual([...px], [255, 255, 255, 255, 0, 0, 0, 255, 255, 127, 127, 255]);
});

test('Bild: Dateiname wie in der App, privat mit p_', () => {
  assert.match(newPhotoPath('u1', false, 5), /^u1\/5-[a-z0-9]+\.jpg$/);
  assert.match(newPhotoPath('u1', true, 5), /^u1\/p_5-[a-z0-9]+\.jpg$/);
});

test('create_riddle: Frage und Lösung sind Pflicht, Belohnung Bild oder Text', () => {
  assert.ok('error' in parseRiddleInput({ loesung: 'x', belohnung_text: 'y' }));
  assert.ok('error' in parseRiddleInput({ frage: 'F?', belohnung_text: 'y' }));
  assert.ok('error' in parseRiddleInput({ frage: 'F?', loesung: '?!', belohnung_text: 'y' }));
  assert.ok('error' in parseRiddleInput({ frage: 'F?', loesung: 'x' }));
  assert.ok('error' in parseRiddleInput({ frage: 'x'.repeat(301), loesung: 'x', belohnung_text: 'y' }));
  assert.ok('error' in parseRiddleInput({ frage: 'F?', loesung: 'x'.repeat(201), belohnung_text: 'y' }));
  assert.ok('error' in parseRiddleInput({ frage: 'F?', loesung: 'x', belohnung_text: 'y'.repeat(2001) }));
  assert.ok('error' in parseRiddleInput({ frage: 'F?', loesung: 'x', bild_url: 'https://example.org/a.png', belohnung_text: 'y'.repeat(501) }));
  const text = parseRiddleInput({ frage: ' Wer wohnt im Kiez? ', loesung: 'Die Krabbe', belohnung_text: 'Richtig!' });
  assert.ok(!('error' in text));
  assert.equal(text.question, 'Wer wohnt im Kiez?');
  assert.equal(text.image, null);
  assert.equal(text.draft, false);
  const photo = parseRiddleInput({ frage: 'F?', loesung: 'x', bild_url: 'https://example.org/a.png', entwurf: true });
  assert.ok(!('error' in photo) && photo.image && photo.draft && photo.rewardText === '');
});

test('create_riddle: Lösung zuerst, Varianten ohne Doppelte nach dem Vergleich', () => {
  const r = parseRiddleInput({ frage: 'F?', loesung: 'Straße', varianten: ['strasse', 'STRASSE!', 'Strasze', ''], belohnung_text: 'y' });
  assert.ok(!('error' in r));
  assert.deepEqual(r.answers, ['Straße', 'Strasze']);
  assert.ok('error' in parseRiddleInput({ frage: 'F?', loesung: 'a', varianten: Array.from({ length: 20 }, (_, i) => `v${i}`), belohnung_text: 'y' }));
});

test('Rätsel: Vergleich wie riddle_normalize', () => {
  assert.equal(normalizeGuess('  Über-Straße! '), 'ueber strasse');
  assert.equal(normalizeGuess('Café'), 'cafe');
  assert.equal(normalizeGuess('Кот'), 'кот');
});

test('list_posts: Rätsel zeigen ihre Frage', () => {
  assert.equal(postPreview('', null, 'Wer bin ich?'), 'Wer bin ich?');
});

// Ausbau „Alles außer Coins“ (Maria Arkadieff, 12.12.2026)

const UUID_A = '8aeba417-f2e5-40a9-bdda-b91d1b5041c3';
const IMG = 'https://example.org/a.jpg';

test('Publikum: Gruppe und Schaufenster brauchen eine ID, sehr privat nicht im Schaufenster', () => {
  const all = ['ueberall', 'kiez', 'privat', 'gruppe', 'schaufenster'] as const;
  assert.deepEqual(parseAudience({}, all, 'x'), { kind: 'ueberall', groupId: null, showcaseId: null, inGroup: false, veryPrivate: false });
  assert.ok('error' in parseAudience({ publikum: 'gruppe' }, all, 'x'));
  assert.ok('error' in parseAudience({ publikum: 'mond' }, all, 'x'));
  assert.ok('error' in parseAudience({ publikum: 'privat' }, ['ueberall'], 'x'));
  const g = parseAudience({ publikum: 'gruppe', gruppe_id: UUID_A, sehr_privat: true }, all, 'x');
  assert.ok(!('error' in g) && g.groupId === UUID_A && g.veryPrivate);
  assert.ok('error' in parseAudience({ publikum: 'schaufenster', schaufenster_id: UUID_A, sehr_privat: true }, all, 'x'));
});

test('create_post: Weiterposten nur aus Überall, Kiez und Schaufenster', () => {
  assert.ok('error' in parsePostInput({ text: 'x', publikum: 'privat', weiterposten: ['bluesky'] }));
  assert.ok('error' in parsePostInput({ text: 'x', publikum: 'gruppe', gruppe_id: UUID_A, weiterposten: ['bluesky'] }));
  assert.ok('error' in parsePostInput({ text: 'x', sehr_privat: true, weiterposten: ['bluesky'] }));
  assert.ok(!('error' in parsePostInput({ text: 'x', publikum: 'kiez', weiterposten: ['bluesky'] })));
});

test('create_post: Schaufenster braucht ein Bild, Entwürfe nur in Überall, Kiez und Privat', () => {
  assert.ok('error' in parsePostInput({ text: 'x', publikum: 'schaufenster', schaufenster_id: UUID_A }));
  assert.ok(!('error' in parsePostInput({ bild_url: IMG, publikum: 'schaufenster', schaufenster_id: UUID_A })));
  assert.ok('error' in parsePostInput({ bild_url: IMG, publikum: 'schaufenster', schaufenster_id: UUID_A, weitere_bilder: [{ bild_url: IMG }] }));
  assert.ok('error' in parsePostInput({ text: 'x', publikum: 'gruppe', gruppe_id: UUID_A, entwurf: true }));
});

test('create_post: Blätter mit Schrift, lange Texte werden Teile zu je 10 Blättern', () => {
  const p = parsePostInput({ blaetter: ['a', ' b '], gestaltung: { schrift: 'rubik', groesse: 1.1, ausrichtung: 'mittig' } });
  assert.ok(!('error' in p));
  assert.deepEqual(p.pages, ['a', ' b']); // wie cleanPages: nur am Ende gekürzt
  assert.equal(p.sheetFont, 'rubik|1.10|center');
  const long = parsePostInput({ blaetter: Array.from({ length: 23 }, (_, i) => `B${i}`) });
  assert.ok(!('error' in long));
  assert.deepEqual(splitParts(long.pages).map((x) => x.length), [10, 10, 3]);
  assert.ok('error' in parsePostInput({ blaetter: Array.from({ length: 51 }, () => 'x') }));
  assert.ok('error' in parsePostInput({ blaetter: Array.from({ length: 11 }, () => 'x'), entwurf: true }));
  assert.ok('error' in parsePostInput({ bild_url: IMG, gestaltung: { schrift: 'rubik' } }));
});

test('Schrift: nur bekannte Schriften, Größe 0,9 bis 1,3', () => {
  assert.equal(parseSheetStyle({}), null);
  assert.equal(parseSheetStyle({ schrift: 'mono' }), 'mono');
  assert.ok(isError(parseSheetStyle({ schrift: 'comic' })));
  assert.ok(isError(parseSheetStyle({ schrift: 'mono', groesse: 2 })));
});

test('Sticker: höchstens 12, Lage zwischen 0 und 1', () => {
  assert.equal(parseStickers(undefined), null);
  const s = parseStickers([{ sticker: UUID_A, x: 0.5, y: 0.2 }]);
  assert.ok(Array.isArray(s) && s[0].ref === UUID_A && s[0].r === 0);
  assert.ok(isError(parseStickers([{ sticker: UUID_A, x: 2, y: 0 }])));
  assert.ok(isError(parseStickers(Array.from({ length: 13 }, () => ({ sticker: UUID_A, x: 0, y: 0 })))));
  assert.ok('error' in parsePostInput({ text: 'x', sticker: [{ sticker: UUID_A, x: 0, y: 0 }] }));
});

test('create_riddle: Bild an der Frage ohne Schrift, nicht privat', () => {
  const base = { frage: 'F?', loesung: 'x', belohnung_text: 'y' };
  const q = parseRiddleInput({ ...base, frage_bild: { bild_url: IMG }, frage_gestaltung: { sticker: [{ sticker: UUID_A, x: 0.1, y: 0.1 }] } });
  assert.ok(!('error' in q) && q.questionImage && q.questionStickers?.length === 1);
  assert.ok('error' in parseRiddleInput({ ...base, frage_bild: { bild_url: IMG }, frage_gestaltung: { schrift: 'rubik' } }));
  assert.ok('error' in parseRiddleInput({ ...base, publikum: 'privat' }));
  assert.ok('error' in parseRiddleInput({ ...base, publikum: 'gruppe', gruppe_id: UUID_A, entwurf: true }));
  assert.ok('error' in parseRiddleInput({ ...base, bild_url: IMG, belohnung_gestaltung: { schrift: 'rubik' } }));
});

test('create_challenge: keine Coins, Kiez braucht Bild, Gruppe Edensteine', () => {
  assert.ok('error' in parseChallengeInput({ art: 'we', titel: 'T', bild_url: IMG, coins: 5 }));
  assert.ok('error' in parseChallengeInput({ art: 'we', titel: 'T' }));
  assert.ok('error' in parseChallengeInput({ art: 'we', titel: 'T', publikum: 'gruppe', gruppe_id: UUID_A }));
  assert.ok('error' in parseChallengeInput({ art: 'we', titel: 'T', bild_url: IMG, publikum: 'privat' }));
  assert.ok('error' in parseChallengeInput({ art: 'we', titel: 'T', bild_url: IMG, frist_tage: 5 }));
  const we = parseChallengeInput({ art: 'we', titel: 'T', bild_url: IMG, edensteine: 3, personen: 4, beitreten: 'anfrage' });
  assert.ok(!('error' in we) && we.kind === 'we' && we.joinMode === 'approval' && we.days === 7 && we.edensteine === 3);
  const g = parseChallengeInput({ art: 'we', titel: 'T', publikum: 'gruppe', gruppe_id: UUID_A, edensteine: 2 });
  assert.ok(!('error' in g));
  const me = parseChallengeInput({ art: 'me', titel: 'Vorher', text: 'so sah es aus', publikum: 'privat' });
  assert.ok(!('error' in me) && me.kind === 'me');
  assert.ok('error' in parseChallengeInput({ art: 'me', titel: 'T', edensteine: 2 }));
  assert.ok('error' in parseChallengeInput({ art: 'me', titel: 'T', text: 'x'.repeat(241) }));
});

test('publish_draft und delete_crosspost: ID, Frist, Plattformen', () => {
  assert.deepEqual(parsePublishInput({ post_id: UUID_A }), { id: UUID_A, days: null, at: null, platforms: [], look: undefined });
  assert.ok('error' in parsePublishInput({ post_id: UUID_A, frist_tage: 2 }));
  assert.deepEqual(parseUncrosspostInput({ post_id: UUID_A }), { id: UUID_A, platforms: null });
  assert.deepEqual(parseUncrosspostInput({ post_id: UUID_A, plattformen: ['bluesky'] }), { id: UUID_A, platforms: ['bluesky'] });
});

test('list_posts: Art und Publikum in den Worten der App', () => {
  assert.equal(postKind({ type: 'photo', riddle_question: 'F?' }), 'rätsel');
  assert.equal(postKind({ type: 'before_after' }), 'me-challenge');
  assert.equal(postKind({ type: 'individual' }), 'we-challenge');
  assert.equal(postKind({ type: 'photo', pages: ['a'] }), 'text');
  assert.equal(postKind({ type: 'photo', image_path: 'u/x.jpg' }), 'bild');
  assert.equal(postAudience({ local_only: true }), 'kiez');
  assert.equal(postAudience({ group_id: UUID_A, very_private: true }), 'gruppe, sehr privat');
});

const isError = (v: unknown) => !!v && typeof v === 'object' && 'error' in v;

test('Ort: Punkt aus Nominatim, auf rund 100 m gerundet', () => {
  assert.deepEqual(coordsFromNominatim([{ lat: '52.49871', lon: '13.42456' }]), { lat: 52.499, lng: 13.425 });
  assert.equal(coordsFromNominatim([]), null);
  assert.equal(coordsFromNominatim({}), null);
  assert.equal(coordsFromNominatim([{ lat: 'x', lon: '1' }]), null);
  assert.equal(coordsFromNominatim([{ lat: '95', lon: '1' }]), null);
});

test('edit_post: nur Geändertes, Schrift nur mit Blättern, Publikum ohne Gruppe', () => {
  assert.ok('error' in parseEditInput({ post_id: UUID_A }));
  assert.ok('error' in parseEditInput({ post_id: UUID_A, coins: 3, titel: 'x' }));
  assert.ok('error' in parseEditInput({ post_id: UUID_A, gestaltung: { schrift: 'rubik' } }));
  assert.ok('error' in parseEditInput({ post_id: UUID_A, publikum: 'gruppe' }));
  assert.ok('error' in parseEditInput({ post_id: UUID_A, ort: '  ' }));
  assert.ok('error' in parseEditInput({ post_id: UUID_A, blaetter: Array.from({ length: 11 }, () => 'x') }));
  const e = parseEditInput({ post_id: UUID_A, titel: 'Neu' });
  assert.ok(!('error' in e) && e.title === 'Neu' && e.body === null && e.pages === null && e.audience === null);
  const p = parseEditInput({ post_id: UUID_A, text: 'Blatt', gestaltung: {} });
  assert.ok(!('error' in p) && p.pages?.[0] === 'Blatt' && p.sheetFont === 'inter');
});

test('add_after: Bild oder Text, Text höchstens 240', () => {
  assert.ok('error' in parseAfterInput({ post_id: UUID_A }));
  assert.ok('error' in parseAfterInput({ post_id: UUID_A, text: 'x'.repeat(241) }));
  const a = parseAfterInput({ post_id: UUID_A, text: 'Sauber!' });
  assert.ok(!('error' in a) && a.text === 'Sauber!' && a.image === null);
});

test('Rätsel: gelöst und falsche Versuche aus den Kommentaren', () => {
  assert.deepEqual(riddleStats([{ riddle_solved: true }, { riddle_solved: false }, { riddle_solved: null }]), { geloest: 1, versuche: 2 });
  assert.deepEqual(riddleStats([]), { geloest: 0, versuche: 0 });
});

// ---------------------------------------------------------------------------
// Routine und Schaufenster-Termine (21.12.2026)
// ---------------------------------------------------------------------------

/** 21.12.2026, 12:00 in Berlin */
const NOW = new Date('2026-12-21T11:00:00Z');
const UUID_S = '33333333-3333-4333-8333-333333333333';

test('Zeitzone: Berliner Ortszeit wird zum richtigen Zeitpunkt, Winter und Sommer', () => {
  assert.equal(zonedToUtc('2026-12-24', '19:00').toISOString(), '2026-12-24T18:00:00.000Z');
  assert.equal(zonedToUtc('2027-07-01', '19:00').toISOString(), '2027-07-01T17:00:00.000Z');
  assert.equal(zonedToUtc('2027-03-28', '03:30').toISOString(), '2027-03-28T01:30:00.000Z');
});

test('Datum wie im Formular, vergangene Tage gehen nicht', () => {
  assert.equal(parseDay('24.12.', NOW), '2026-12-24');
  assert.equal(parseDay('24.12.2026', NOW), '2026-12-24');
  assert.equal(parseDay('2027-01-05', NOW), '2027-01-05');
  assert.equal(parseDay('morgen', NOW), '2026-12-22');
  assert.equal(parseDay('heute', NOW), '2026-12-21');
  // Ohne Jahr der nächste solche Tag
  assert.equal(parseDay('2.1.', NOW), '2027-01-02');
  assert.ok('error' in (parseDay('20.12.2026', NOW) as object));
  assert.ok('error' in (parseDay('31.02.2027', NOW) as object));
  assert.ok('error' in (parseDay('nächste Woche', NOW) as object));
});

test('Uhrzeit und Wochentag', () => {
  assert.equal(parseTime('9:00'), '09:00');
  assert.equal(parseTime('19.30 Uhr'), '19:30');
  assert.equal(parseTime('24:00'), null);
  assert.equal(parseWeekday(3), 3);
  assert.equal(parseWeekday('Freitag'), 5);
  assert.equal(parseWeekday(8), null);
});

test('create_todo: Termin, Frist, pro Woche, feste Tage, ohne Datum', () => {
  const termin = parseTodoInput({ was: 'Ich will Zahnarzt', datum: '24.12.', um: '9:00' }, null, NOW);
  assert.ok(!('error' in termin));
  assert.equal(termin.row.want, 'Zahnarzt');
  assert.equal(termin.row.on_date, '2026-12-24');
  assert.equal(termin.row.at_time, '09:00');
  assert.equal(todoWhen(termin.row), 'Termin am 24.12.2026 um 09:00');
  const frist = parseTodoInput({ was: 'Steuer abgeben', datum: 'morgen', bis: '23:59', pflicht: false }, null, NOW);
  assert.ok(!('error' in frist) && todoWhen(frist.row) === 'Aufgabe am 22.12.2026 bis Tagesende, optional');
  const woche = parseTodoInput({ was: 'joggen', mal: 3, lieblingstag: 'Sa' }, null, NOW);
  assert.ok(!('error' in woche) && woche.row.per_week === 3 && woche.row.preferred_day === 6 && woche.row.on_date === null);
  const tage = parseTodoInput({ was: 'Yoga', tage: [3, 1, 3], um: '7:00', bis: '8:00' }, null, NOW);
  assert.ok(!('error' in tage) && tage.row.weekdays?.join() === '1,3' && todoWhen(tage.row) === 'Mo, Mi von 07:00 bis 08:00');
  const offen = parseTodoInput({ was: 'Kisten besorgen', neuer_stapel: 'Umzug' }, null, NOW);
  assert.ok(!('error' in offen) && todoWhen(offen.row) === 'ohne Datum');
  assert.deepEqual(offen.stack, { name: 'Umzug' });
});

test('create_todo: Grenzen und Felder, die nicht zur Art passen', () => {
  assert.ok('error' in parseTodoInput({ was: '' }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x'.repeat(61) }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x', art: 'einmal' }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x', art: 'ohne_datum', um: '9:00' }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x', mal: 3, um: '9:00' }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x', mal: 8 }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x', tage: [] , art: 'feste_tage' }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x', mal: 2, stapel_id: UUID_A }, null, NOW));
  assert.ok('error' in parseTodoInput({ was: 'x', link: 'javascript:alert(1)' }, null, NOW));
  const link = parseTodoInput({ was: 'x', link: 'kiezcoins.de' }, null, NOW);
  assert.ok(!('error' in link) && link.row.link === 'https://kiezcoins.de');
});

test('edit_todo: Was fehlt, bleibt; neue Art leert die alten Zeiten und den Stapel', () => {
  const old = {
    want: 'Yoga', description: 'Matte mit', per_week: null, preferred_day: null, weekdays: [1, 3], on_date: null,
    at_time: '07:00:00', until_time: null, required: true, place: null, phone: null, link: null, stack_id: null,
  };
  const keep = parseTodoInput({ was: 'Pilates' }, old, NOW);
  assert.ok(!('error' in keep) && keep.row.weekdays?.join() === '1,3' && keep.row.at_time === '07:00' && keep.row.description === 'Matte mit');
  const once = { ...old, weekdays: null, on_date: '2026-12-30', at_time: null, stack_id: UUID_S };
  const toWeek = parseTodoInput({ art: 'pro_woche', mal: 2 }, once, NOW);
  assert.ok(!('error' in toWeek) && toWeek.row.on_date === null && toWeek.row.per_week === 2 && toWeek.stack === null);
  const dated = parseTodoInput({ datum: '2.1.' }, { ...once, on_date: null }, NOW);
  assert.ok(!('error' in dated) && dated.row.on_date === '2027-01-02' && dated.stack === undefined);
  const off = parseTodoInput({ stapel_id: '' }, once, NOW);
  assert.ok(!('error' in off) && off.stack === null && off.row.on_date === '2026-12-30');
});

test('delete_todo: wie die Knöpfe an der Karte', () => {
  assert.deepEqual(parseTodoEnd({ aufgabe_id: UUID_A }), { id: UUID_A, how: 'loeschen' });
  assert.ok('error' in parseTodoEnd({ aufgabe_id: UUID_A, wie: 'weg' }));
  assert.ok('error' in parseTodoEnd({ aufgabe_id: 'x' }));
});

test('create_event: Pflichtfelder, Ende über Mitternacht, Grenzen', () => {
  const e = parseEventInput({ titel: 'Flohmarkt', datum: '24.12.', beginn: '22:00', ende: '1:00' }, null, NOW);
  assert.ok(!('error' in e));
  assert.equal(e.fields.starts_at, '2026-12-24T21:00:00.000Z');
  assert.equal(e.fields.ends_at, '2026-12-25T00:00:00.000Z');
  assert.equal(eventWhen(e.fields), '24.12.2026, 22:00 bis 25.12.2026, 01:00');
  assert.ok('error' in parseEventInput({ datum: '24.12.', beginn: '19:00' }, null, NOW));
  assert.ok('error' in parseEventInput({ titel: 'x', beginn: '19:00' }, null, NOW));
  assert.ok('error' in parseEventInput({ titel: 'x', datum: '24.12.' }, null, NOW));
  assert.ok('error' in parseEventInput({ titel: 'x'.repeat(81), datum: '24.12.', beginn: '19:00' }, null, NOW));
  assert.ok('error' in parseEventInput({ titel: 'x', datum: '24.12.', beginn: '19:00', text: 'x'.repeat(1001) }, null, NOW));
  assert.ok('error' in parseEventInput({ titel: 'x', datum: '24.12.', beginn: '19:00', weiterposten: ['x'] }, null, NOW));
});

test('edit_event: Zeit bleibt, ende "" entfernt das Ende', () => {
  const old = { title: 'Flohmarkt', body: null, location: 'Hof', starts_at: '2026-12-24T18:00:00.000Z', ends_at: '2026-12-24T21:00:00.000Z' };
  const t = parseEventInput({ titel: 'Hofflohmarkt' }, old, NOW);
  assert.ok(!('error' in t) && t.fields.starts_at === old.starts_at && t.fields.ends_at === old.ends_at && t.fields.location === 'Hof');
  const moved = parseEventInput({ beginn: '17:00' }, old, NOW);
  assert.ok(!('error' in moved) && moved.fields.starts_at === '2026-12-24T16:00:00.000Z' && moved.fields.ends_at === old.ends_at);
  const open = parseEventInput({ ende: '' }, old, NOW);
  assert.ok(!('error' in open) && open.fields.ends_at === null);
});

test('JSON-RPC-Liste: der Reihe nach, leer oder zu lang ein Fehler', async () => {
  const order: number[] = [];
  const tools = { x: async (args: Record<string, unknown>) => (order.push(args.n as number), toolText('ok')) };
  const call = (n: number) => ({ jsonrpc: '2.0', id: n, method: 'tools/call', params: { name: 'x', arguments: { n } } });
  const ok = (await handleBatch([call(1), call(2), { jsonrpc: '2.0', method: 'notifications/initialized' }], tools)) as unknown[];
  assert.equal(ok.length, 2);
  assert.deepEqual(order, [1, 2]);
  const empty = (await handleBatch([], tools)) as { error: { code: number } };
  assert.equal(empty.error.code, -32600);
  const many = (await handleBatch(Array.from({ length: BATCH_MAX + 1 }, (_, i) => call(i)), tools)) as { error: { code: number } };
  assert.equal(many.error.code, -32600);
  assert.equal(order.length, 2);
});

test('parseWhen: Zeitpunkt zum Planen in deutscher Zeit oder ISO', () => {
  const now = new Date('2026-12-27T20:00:00Z'); // 21:00 in Berlin
  assert.equal(parseWhen('28.12. 18:00', now), '2026-12-28T17:00:00.000Z');
  assert.equal(parseWhen('morgen 9:00', now), '2026-12-28T08:00:00.000Z');
  assert.equal(parseWhen('2026-12-28 9.30 Uhr', now), '2026-12-28T08:30:00.000Z');
  assert.equal(parseWhen('heute um 21:30', now), '2026-12-27T20:30:00.000Z');
  assert.equal(parseWhen('2027-06-01T12:00:00+02:00', new Date('2027-05-01T00:00:00Z')), '2027-06-01T10:00:00.000Z');
  assert.ok('error' in (parseWhen('heute 21:01', now) as object), 'weniger als 2 Minuten');
  assert.ok('error' in (parseWhen('heute 20:00', now) as object), 'vorbei');
  assert.ok('error' in (parseWhen('2027-03-01T12:00:00Z', now) as object), 'mehr als 60 Tage');
  assert.ok('error' in (parseWhen('bald', now) as object));
  assert.ok('error' in (parseWhen('28.12.', now) as object), 'ohne Uhrzeit');
});

test('Planen: create_post wird Entwurf, Weiterposten geht mit', () => {
  const input = parsePostInput({ text: 'x', um: '2099-01-01T12:00:00Z', weiterposten: ['bluesky'] });
  assert.ok('error' in input, 'weiter als 60 Tage');
  const at = new Date(Date.now() + 86_400_000).toISOString();
  const ok = parsePostInput({ text: 'x', um: at, weiterposten: ['bluesky'] });
  assert.ok(!('error' in ok));
  if (!('error' in ok)) {
    assert.equal(ok.draft, true);
    assert.equal(ok.at, new Date(at).toISOString());
    assert.deepEqual(ok.platforms, ['bluesky']);
  }
  assert.ok('error' in parsePostInput({ text: 'x', um: at, publikum: 'schaufenster', schaufenster_id: '00000000-0000-4000-8000-000000000000' }));
  const pub = parsePublishInput({ post_id: '00000000-0000-4000-8000-000000000000', um: at, weiterposten: ['mastodon'] });
  assert.ok(!('error' in pub) && pub.at === new Date(at).toISOString());
  assert.ok('error' in parsePublishInput({ post_id: '00000000-0000-4000-8000-000000000000', um: at, frist_tage: 14 }));
});
