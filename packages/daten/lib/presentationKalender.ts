import { DEMO_USER, IS_KALENDER, PRESENTATION, demoSession } from './presentation';

/**
 * Vorführung von KiezCoins Calendar mit kleiner Datenbank im Arbeitsspeicher (Maria Arkadieff, 29.12.2026: Seite
 * kiezcoins.de/de/kalender-app „wie in anderen Prototypen aktuelle App mit einer begrenzten lokalen DB“). Die Webseite
 * bettet <Adresse des Kalenders>/vorfuehrung?ziel=<pfad> ins Telefon ein. Anders als die Vorführung des Beispielcafés
 * (presentation.ts, Antworten aus einer Aufnahme) muss man hier eintragen, abhaken und verschieben können. Darum
 * beantwortet `kalenderFetch` die Anfragen der App wie PostgREST, aber aus Tabellen im Arbeitsspeicher:
 * - Beispieldaten rund um den heutigen Tag (`seed`), in der Sprache der Seite;
 * - nichts geht ins Netz, nichts landet im Speicher des Browsers (presentation.ts ersetzt localStorage); Neuladen
 *   setzt alles zurück;
 * - begrenzt: höchstens `MAX_ROWS` Zeilen je Tabelle und `MAX_BODY` Zeichen je Anfrage, sonst eine Fehlermeldung.
 * Was PostgREST hier kann, ist nur, was die Kalender-App fragt: Filter eq/neq/gt/gte/lt/lte/is/in/like/ilike/cs, not.,
 * or=(…), order, limit, eine Zeile (`maybeSingle`), Anzahl (`count`), insert/upsert/update/delete. Eingebettete
 * Tabellen (`group_members(…)`) gibt es nicht; die Tabellen dahinter sind in der Vorführung leer.
 */
export const KALENDER_PRESENTATION = PRESENTATION && IS_KALENDER;

export const MAX_ROWS = 300;
const MAX_BODY = 20000;

type Row = Record<string, unknown>;
const tables = new Map<string, Row[]>();

// ---------------------------------------------------------------------------
// Beispieldaten (relativ zu heute, damit der Tag nie leer ist)
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (add: number, h = 0, m = 0) => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate() + add, h, m);
};
/** 1 = Montag … 7 = Sonntag */
const weekdayOf = (d: Date) => ((d.getDay() + 6) % 7) + 1;

function english(): boolean {
  try {
    const wanted = new URLSearchParams(window.location.search).get('sprache');
    return (wanted ?? navigator.language ?? 'de').slice(0, 2) !== 'de';
  } catch {
    return false;
  }
}

export function seed(en = english()) {
  const w = (de: string, e: string) => (en ? e : de);
  const created = at(-21).toISOString();
  const r = (id: string, want: string, extra: Row): Row => ({
    id,
    user_id: DEMO_USER,
    want,
    description: null,
    per_week: null,
    weekdays: null,
    at_time: null,
    on_date: null,
    until_time: null,
    required: null,
    place: null,
    phone: null,
    link: null,
    stack_id: null,
    remind_before: null,
    archived_at: null,
    ended_as: null,
    created_at: created,
    ...extra,
  });
  const today = dayOf(at(0));
  const tomorrow = dayOf(at(1));
  const stacks: Row[] = [
    { id: 'stapel-haus', user_id: DEMO_USER, name: w('Haushalt', 'Home'), created_at: at(-30).toISOString() },
    { id: 'stapel-arbeit', user_id: DEMO_USER, name: w('Arbeit', 'Work'), created_at: at(-29).toISOString() },
  ];
  const reminders: Row[] = [
    r('yoga', 'Yoga', { weekdays: [1, 4], at_time: '08:00' }),
    r('klavier', w('Klavier üben', 'Piano practice'), { weekdays: [1, 2, 3, 4, 5, 6, 7], at_time: '18:00' }),
    r('joggen', w('Joggen', 'Running'), {
      per_week: 3,
      at_time: '07:30',
      place: w('Karl-Heine-Kanal, ab Stelzenhaus', 'Canal path, from the old bridge'),
      description: w('5 km locker, danach 10 Minuten dehnen.', '5 km easy, then 10 minutes of stretching.'),
    }),
    r('lesen', w('Lesen vor dem Schlafen', 'Reading before bed'), { weekdays: [1, 2, 3, 4, 5, 6, 7], at_time: '21:30' }),
    r('pflanzen', w('Pflanzen gießen', 'Water the plants'), { weekdays: [3, 7] }),
    r('blut', w('Blutabnahme', 'Blood test'), { on_date: today, at_time: '09:30', until_time: '10:15', place: w('Praxis am Lindenauer Markt', 'Practice on the market square') }),
    r('zahnarzt', w('Zahnarzt', 'Dentist'), { on_date: today, at_time: '12:30', place: 'Karl-Heine-Straße 40' }),
    r('steuer', w('Steuer abgeben', 'Send off the tax return'), { on_date: today, until_time: '18:00', required: true, stack_id: 'stapel-arbeit' }),
    r('elternabend', w('Elternabend', 'Parents’ evening'), { on_date: today, at_time: '19:30' }),
    r('kunde', w('Kundengespräch', 'Client call'), { on_date: tomorrow, at_time: '10:00' }),
    r('larisa', w('Larisa anrufen', 'Call Larisa'), { on_date: tomorrow }),
    r('milch', w('Milch kaufen', 'Buy milk'), { stack_id: 'stapel-haus' }),
    r('fenster', w('Fenster putzen', 'Clean the windows'), { stack_id: 'stapel-haus' }),
    r('telefon', w('Telefonnummer bestätigen', 'Confirm phone number'), { stack_id: 'stapel-arbeit' }),
  ];
  // Haken der letzten drei Wochen: Yoga meist, Klavier oft, Joggen zweimal die Woche, Lesen fast immer
  const done: Row[] = [];
  const skipped: Row[] = [];
  for (let i = 1; i <= 21; i++) {
    const wd = weekdayOf(at(-i));
    const tick = (id: string, h: number, m = 5) => done.push({ id: `${id}-${i}`, user_id: DEMO_USER, reminder_id: id, done_at: at(-i, h, m).toISOString() });
    if ((wd === 1 || wd === 4) && i % 5) tick('yoga', 8);
    if (i % 4 && i !== 3) tick('klavier', 18, 20);
    if (wd === 2 || wd === 6) tick('joggen', 7, 40);
    if (i % 6) tick('lesen', 21, 45);
    if ((wd === 3 || wd === 7) && i !== 4) tick('pflanzen', 10);
  }
  skipped.push({ id: 'pause-1', user_id: DEMO_USER, reminder_id: 'klavier', day: dayOf(at(-3)) });
  // Heute schon geschafft, damit der Tag beides zeigt
  done.push({ id: 'blut-heute', user_id: DEMO_USER, reminder_id: 'blut', done_at: at(0, 10, 10).toISOString() });

  tables.clear();
  tables.set('reminders', reminders);
  tables.set('reminder_stacks', stacks);
  tables.set('reminder_done', done);
  tables.set('reminder_skipped', skipped);
  tables.set('profile_settings', [
    {
      user_id: DEMO_USER,
      onboarded: true,
      push: false,
      suggest_times: true,
      terms_accepted_at: created,
      privacy_accepted_at: created,
      age_confirmed_at: created,
    },
  ]);
  tables.set('profiles', [{ id: DEMO_USER, name: 'Alex', handle: 'alex', kiez: 'Lindenau' }]);
  tables.set('routine_calendars', [
    { id: 'google', user_id: DEMO_USER, name: 'Google', url: 'https://calendar.google.com/calendar/ical/beispiel/basic.ics', shown: true, notify: false, created_at: created },
  ]);
  tables.set('travel_home', [{ user_id: DEMO_USER, latitude: 51.335, longitude: 12.333 }]);
}

/** Termine des verbundenen Beispielkalenders (Function `kalender`, action „events“) */
function linkedEvents() {
  const en = english();
  const ev = (id: string, title: string, add: number, h: number, m: number, minutes: number, location?: string) => ({
    id,
    title,
    start: at(add, h, m).toISOString(),
    end: new Date(at(add, h, m).getTime() + minutes * 60000).toISOString(),
    allDay: false,
    calendar: 'Google',
    calendarId: 'google',
    location,
  });
  return [
    ev('g1', en ? 'Choir rehearsal' : 'Chorprobe', 0, 16, 0, 90, en ? 'St Philip’s Church' : 'Philippuskirche'),
    ev('g2', en ? 'Book club' : 'Lesekreis', 1, 19, 0, 60),
    ev('g3', en ? 'Team meeting' : 'Teamrunde', 2, 9, 30, 45),
    ev('g4', en ? 'Lunch with Sam' : 'Mittag mit Sam', -1, 12, 30, 60),
  ];
}

// ---------------------------------------------------------------------------
// PostgREST im Kleinen
// ---------------------------------------------------------------------------

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(value), { status, headers: { 'content-type': 'application/json', ...headers } });

const limitReached = () =>
  json({ code: 'P0001', details: null, hint: null, message: `Vorführung: höchstens ${MAX_ROWS} Einträge. Neu laden setzt alles zurück.` }, 400);

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function parseValue(raw: string): unknown {
  if (raw === 'null') return null;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return raw.replace(/^"(.*)"$/, '$1');
}

/** Wert der Zeile mit dem Filterwert vergleichen: Zahlen als Zahlen, Zeitpunkte als Zeitpunkte, sonst Text */
function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' || (typeof a === 'string' && typeof b === 'string' && /^-?\d+(\.\d+)?$/.test(a) && /^-?\d+(\.\d+)?$/.test(b))) {
    return Number(a) - Number(b);
  }
  const as = String(a);
  const bs = String(b);
  // Zeitpunkt gegen Zeitpunkt (Zeitzonen-Schreibweisen gleichziehen); reine Tage bleiben Text
  if (/^\d{4}-\d\d-\d\dT/.test(as) && /^\d{4}-\d\d-\d\dT/.test(bs)) return new Date(as).getTime() - new Date(bs).getTime();
  return as < bs ? -1 : as > bs ? 1 : 0;
}

const listOf = (raw: string) =>
  raw
    .replace(/^[({]|[)}]$/g, '')
    .split(',')
    .map((x) => parseValue(x.trim()))
    .filter((x) => x !== '');

function test(row: Row, column: string, expr: string): boolean {
  let negate = false;
  let e = expr;
  if (e.startsWith('not.')) {
    negate = true;
    e = e.slice(4);
  }
  const dot = e.indexOf('.');
  const op = e.slice(0, dot);
  const raw = e.slice(dot + 1);
  const v = row[column];
  let ok: boolean;
  switch (op) {
    case 'eq':
      ok = v !== null && v !== undefined && compare(v, parseValue(raw)) === 0;
      break;
    case 'neq':
      ok = v !== null && v !== undefined && compare(v, parseValue(raw)) !== 0;
      break;
    case 'gt':
      ok = v !== null && v !== undefined && compare(v, raw) > 0;
      break;
    case 'gte':
      ok = v !== null && v !== undefined && compare(v, raw) >= 0;
      break;
    case 'lt':
      ok = v !== null && v !== undefined && compare(v, raw) < 0;
      break;
    case 'lte':
      ok = v !== null && v !== undefined && compare(v, raw) <= 0;
      break;
    case 'is':
      ok = raw === 'null' ? v === null || v === undefined : raw === 'true' ? v === true : raw === 'false' ? v === false : false;
      break;
    case 'in':
      ok = listOf(raw).some((x) => v !== null && v !== undefined && compare(v, x) === 0);
      break;
    case 'like':
    case 'ilike': {
      const pattern = new RegExp(`^${raw.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*')}$`, op === 'ilike' ? 'i' : '');
      ok = typeof v === 'string' && pattern.test(v);
      break;
    }
    case 'cs':
      ok = Array.isArray(v) && listOf(raw).every((x) => v.some((y) => compare(y, x) === 0));
      break;
    case 'ov':
      ok = Array.isArray(v) && listOf(raw).some((x) => v.some((y) => compare(y, x) === 0));
      break;
    default:
      ok = true;
  }
  return negate ? !ok : ok;
}

/** „or=(a.is.null,a.gte.2026-12-01)“: Teile an Kommas außerhalb von Klammern trennen */
function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

function testGroup(row: Row, kind: 'or' | 'and', inner: string): boolean {
  const parts = splitTop(inner.replace(/^\(|\)$/g, ''));
  const results = parts.map((p) => {
    if (p.startsWith('or(')) return testGroup(row, 'or', p.slice(2));
    if (p.startsWith('and(')) return testGroup(row, 'and', p.slice(3));
    const dot = p.indexOf('.');
    return test(row, p.slice(0, dot), p.slice(dot + 1));
  });
  return kind === 'or' ? results.some(Boolean) : results.every(Boolean);
}

function matches(row: Row, params: URLSearchParams): boolean {
  for (const [key, value] of params) {
    if (RESERVED.has(key)) continue;
    if (key === 'or' || key === 'and') {
      if (!testGroup(row, key, value)) return false;
    } else if (!test(row, key, value)) return false;
  }
  return true;
}

function ordered(rows: Row[], order: string | null): Row[] {
  if (!order) return rows;
  const keys = order.split(',').map((o) => {
    const [col, ...mods] = o.split('.');
    return { col, desc: mods.includes('desc'), nullsFirst: mods.includes('nullsfirst') };
  });
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const x = a[k.col];
      const y = b[k.col];
      if (x === y) continue;
      const xn = x === null || x === undefined;
      const yn = y === null || y === undefined;
      if (xn || yn) {
        if (xn && yn) continue;
        // PostgREST: NULL zuletzt bei aufsteigend, zuerst bei absteigend
        const nullFirst = k.nullsFirst || k.desc;
        return xn ? (nullFirst ? -1 : 1) : nullFirst ? 1 : -1;
      }
      const c = compare(x, y);
      if (c) return k.desc ? -c : c;
    }
    return 0;
  });
}

const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Standardwerte wie in der Datenbank: Schlüssel, Besitzer, Zeitpunkt, bei Haken die Uhrzeit des Abhakens */
function withDefaults(table: string, row: Row): Row {
  const now = new Date().toISOString();
  const base: Row = { user_id: DEMO_USER, created_at: now };
  if (table !== 'profile_settings' && table !== 'travel_home') base.id = uuid();
  if (table === 'reminder_done') base.done_at = now;
  if (table === 'reminders') Object.assign(base, { archived_at: null, ended_as: null, description: null, per_week: null, weekdays: null, at_time: null, on_date: null, until_time: null, required: null, stack_id: null });
  return { ...base, ...row };
}

function respondRows(rows: Row[], request: Request, status = 200): Response {
  const accept = request.headers.get('accept') ?? '';
  const prefer = request.headers.get('prefer') ?? '';
  const headers: Record<string, string> = {};
  if (prefer.includes('count=')) headers['content-range'] = rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0';
  if (accept.includes('vnd.pgrst.object')) {
    if (rows.length !== 1) return json({ code: 'PGRST116', details: `The result contains ${rows.length} rows`, hint: null, message: 'JSON object requested, multiple (or no) rows returned' }, 406);
    return json(rows[0], status, headers);
  }
  return json(rows, status, headers);
}

async function rest(request: Request, url: URL, table: string): Promise<Response> {
  const method = request.method.toUpperCase();
  const params = url.searchParams;
  const prefer = request.headers.get('prefer') ?? '';
  const rows = tables.get(table) ?? [];
  if (!tables.has(table)) tables.set(table, rows);
  const hit = () => rows.filter((r) => matches(r, params));
  const back = (changed: Row[], status: number) => (prefer.includes('return=representation') ? respondRows(changed, request, status) : json(null, 204));

  if (method === 'GET' || method === 'HEAD') {
    let found = ordered(hit(), params.get('order'));
    const total = found.length;
    const offset = Number(params.get('offset') ?? 0);
    const limit = params.get('limit');
    found = found.slice(offset, limit ? offset + Number(limit) : undefined);
    if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': `*/${total}` } });
    const res = respondRows(found, request);
    if (prefer.includes('count=')) res.headers.set('content-range', found.length ? `${offset}-${offset + found.length - 1}/${total}` : `*/${total}`);
    return res;
  }

  const body = await request.text();
  if (body.length > MAX_BODY) return limitReached();
  let parsed: unknown = null;
  try {
    parsed = body ? JSON.parse(body) : null;
  } catch {
    return json({ code: 'PGRST102', message: 'Invalid body' }, 400);
  }

  if (method === 'POST') {
    const incoming = (Array.isArray(parsed) ? parsed : [parsed]).filter(Boolean) as Row[];
    const conflict = params.get('on_conflict')?.split(',');
    const merge = prefer.includes('resolution=merge-duplicates');
    const ignore = prefer.includes('resolution=ignore-duplicates');
    const changed: Row[] = [];
    for (const row of incoming) {
      const full = withDefaults(table, row);
      const keys = conflict ?? (table === 'profile_settings' || table === 'travel_home' ? ['user_id'] : ['id']);
      const same = (merge || ignore || conflict) && rows.find((r) => keys.every((k) => full[k] !== undefined && compare(r[k], full[k]) === 0));
      if (same) {
        if (ignore) continue;
        Object.assign(same, row);
        changed.push(same);
        continue;
      }
      if (rows.length >= MAX_ROWS) return limitReached();
      rows.push(full);
      changed.push(full);
    }
    return back(changed, 201);
  }
  if (method === 'PATCH') {
    const changed = hit();
    for (const r of changed) Object.assign(r, parsed as Row);
    return back(changed, 200);
  }
  if (method === 'DELETE') {
    const gone = hit();
    tables.set(
      table,
      rows.filter((r) => !gone.includes(r)),
    );
    return back(gone, 200);
  }
  return json(null, 405);
}

/** Aufrufe von Datenbankfunktionen: nur, was der Kalender braucht, sonst „nichts“ */
function rpc(name: string): Response {
  switch (name) {
    case 'calendar_busy':
      return json([]);
    case 'routine_feed_token':
      return json('vorfuehrung');
    case 'routine_feed_paused':
      return json(false);
    default:
      return json(null);
  }
}

let seeded = false;

/** `fetch` für den Supabase-Client in der Vorführung des Kalenders: alles aus den Tabellen oben, nichts ins Netz */
export async function kalenderFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!seeded) {
    seed();
    seeded = true;
  }
  const request = new Request(input, init);
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith('/auth/v1/')) {
    if (path === '/auth/v1/user') return json(demoSession().user);
    if (path === '/auth/v1/token') return json(demoSession());
    return json({});
  }
  if (path.startsWith('/functions/v1/kalender')) {
    let action: string | undefined;
    try {
      action = (JSON.parse((await request.text()) || '{}') as { action?: string }).action;
    } catch {}
    return json(action === 'events' ? { events: linkedEvents() } : {});
  }
  if (path.startsWith('/functions/')) return json({});
  if (path.startsWith('/storage/')) return json({ Key: 'vorfuehrung', Id: 'vorfuehrung' });
  if (path.startsWith('/rest/v1/rpc/')) return rpc(path.slice('/rest/v1/rpc/'.length));
  if (path.startsWith('/rest/v1/')) return rest(request, url, decodeURIComponent(path.slice('/rest/v1/'.length)));
  return json(null, 404);
}

/** Für Tests: Tabelle lesen */
export const tableRows = (name: string) => tables.get(name) ?? [];
